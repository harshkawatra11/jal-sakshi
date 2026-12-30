"""One seeded scenario per demo session: villages, wells, tankers, weather, bills and calls, all in memory.

Times are hours counted from 00:00 of day 0 (29 May 2026 in the replay, today in live mode).
Truth (true_l, Bill.truth) stays here; everything handed out goes through public().
"""
import copy
import json
import random
from collections import defaultdict
from datetime import date, datetime, timedelta, timezone
from functools import cache
from math import ceil, floor, hypot

import httpx

from . import allocate, dust, ledger, tank
from .checks import CONFIDENT, MAX_ATTEMPTS, run_checks, verdict
from .geo import DATA, geo
from .plan import DAY_END, FILL_H, MARKED, UNLOAD_H, WINDY
from .roads import CLOSE_AT
from .types import Answer, Bill, Tanker, Village, Well, public, trip_row

REPLAY_DAY, REPLAY_HOUR = date(2026, 5, 29), 17.0
IST = timezone(timedelta(hours=5, minutes=30))
TANKER_L, TANKERS = 5000, 8
SAFE_L_DAY = {"biramsar": 120_000, "moolsagar": 90_000, "kuchhri": 80_000}  # ASSUMPTION
LOCAL_SHARE = (0.86, 0.94)  # SIMULATED: share of demand met by pipe or local source
LOCAL_SHARE_FIXED = {"ramgarh": 0.97, "lanela": 0.85}  # the large village has more piped supply
TANK_DAYS, TANK_MIN_L = 3, 10_000  # a full tank is about 3 days of use and holds at least two loads
LANELA_HOURS = 19
OPENING_HOURS = (34, 68)  # SIMULATED: hours of water in the other villages when the demo opens
OFF_ROAD_PEOPLE = 300  # SIMULATED
CONTACTS = 5
UNHEARD_ERR = 0.5  # ASSUMPTION: a load nobody in the village confirmed is known to about half its litres
LIVE_NOTICE = "Today's forecast could not be reached, so this is the replay of a week when storms were reported."
HOURLY = "wind_gusts_10m,wind_direction_10m,temperature_2m,precipitation,soil_moisture_0_to_7cm"
SPOT = "latitude=26.91&longitude=70.91&timezone=Asia/Kolkata&past_days=61&forecast_days=3&hourly="
FORECAST_URL = "https://api.open-meteo.com/v1/forecast?" + SPOT + HOURLY
DUST_URL = "https://air-quality-api.open-meteo.com/v1/air-quality?" + SPOT + "dust"
USER_AGENT = {"User-Agent": "jal-sakshi/1.0"}


def fetch_json(url: str) -> dict:
    reply = httpx.get(url, timeout=10, headers=USER_AGENT)
    reply.raise_for_status()
    return reply.json()


@cache
def _replay_weather() -> dict:
    return json.loads((DATA / "weather_storm.json").read_text(encoding="utf-8"))


@cache
def _census() -> dict:
    return json.loads((DATA / "census.json").read_text(encoding="utf-8"))["villages"]


@cache
def _dust_model() -> dict:
    return dust.load_model()


def _live_weather(fetch) -> dict:
    out = dict(fetch(FORECAST_URL)["hourly"])
    air = fetch(DUST_URL)["hourly"]
    level = dict(zip(air["time"], air["dust"], strict=True))
    out["dust"] = [level.get(t) for t in out["time"]]
    return out


def warning_hours(from_h: float, to_h: float) -> range:
    """The whole clock hours a window touches."""
    return range(floor(from_h), ceil(to_h - 1e-9))


class World:
    def __init__(self, seed: int = 1, mode: str = "storm", fetch=None, weather: dict | None = None, start=None):
        if mode not in ("storm", "live"):
            raise ValueError("mode must be storm or live")
        self.seed, self.mode, self.notice = seed, mode, ""
        self.day0, self.now_h = REPLAY_DAY, REPLAY_HOUR
        if weather is not None:  # a stored run: the same forecast and the same opening hour as the first time
            self.day0, self.now_h = date.fromisoformat(start[0]), float(start[1])
        elif mode == "live":
            try:
                weather = _live_weather(fetch or fetch_json)
                now = datetime.now(IST)
                if f"{now:%Y-%m-%d}T00:00" not in weather["time"]:
                    raise ValueError("forecast does not cover today")
                self.day0, self.now_h = now.date(), float(now.hour)
            except (OSError, ValueError, KeyError, httpx.HTTPError):
                weather, self.mode, self.notice = None, "storm", LIVE_NOTICE
        self.live_weather = weather
        self.opened = (self.day0.isoformat(), self.now_h)
        self._load_weather(weather or _replay_weather())
        self.geo = geo()
        self.version = 1
        self.warnings: list[tuple[float, float]] = []
        self.ledger: list[dict] = []
        self.bills: list[Bill] = []
        self.planned, self.waiting = [], []
        self.meter = defaultdict(float)  # (well_id, day) -> litres drawn
        self.heard = defaultdict(list)  # bill id -> hour of each answer
        self.tried = defaultdict(list)  # bill id -> contacts already called
        self.decisions: dict[str, tuple[str, str]] = {}
        self.credited: dict[str, float] = {}
        self.doubted: set[str] = set()  # bills whose litres were credited on an engineer's word
        self._verdicts: dict[str, tuple[str, str]] = {}
        self._progress: dict[str, set] = {}
        self._next_trip = 1
        self.plan_version = 0
        self.plan_info: dict = {}  # objective, limits used and unmet litres of the last plan
        self.down: dict[str, list[tuple[float, float]]] = {}  # tanker id -> hours off the road
        self.well_cut: dict[str, float] = {}  # well id -> share of its safe limit that is left
        self.closed: frozenset = frozenset()  # road pieces reported closed
        self.lost: list[dict] = []  # approved trips that could not be finished
        self.late = lambda trip: 0.0  # minutes a trip runs late, found out as it starts
        self.after_step = lambda: None
        self.tanker_back: dict[str, float] = {}
        self.blocked = lambda trip: ""  # why an approved trip cannot start now
        self.auto = True  # plan again by itself after a warning; the operations layer asks the engineer instead
        self._rng = random.Random(seed)
        self._build_places()
        self._build_opening_bills()

    # weather

    def _load_weather(self, weather: dict) -> None:
        self._days = dust.daily_features(weather)
        self._wind = dict(zip(weather["time"], weather["wind_direction_10m"], strict=True))
        self._levels = {}

    def _date(self, day: int) -> str:
        return (self.day0 + timedelta(day)).isoformat()

    def _row(self, day: int) -> dict:
        key = self._date(day)
        if key in self._days:
            return self._days[key]
        dates = sorted(self._days)
        return self._days[dates[-1] if key > dates[-1] else dates[0]]

    def tmax(self, day: int) -> float:
        return self._row(day)["tmax"]

    def _day_risk(self, day: int) -> tuple[float, float, list[float]] | None:
        key = self._date(day)
        if key not in self._days:
            return None
        if key not in self._levels:
            row = self._days[key]
            level, chance = dust.day_level(_dust_model(), row)
            self._levels[key] = (level, chance, dust.hourly_risk(level, row["gusts"]))
        return self._levels[key]

    def warned(self, hour: float) -> bool:
        h = floor(hour)
        return any(h in warning_hours(a, b) for a, b in self.warnings)

    def _modelled_risk(self, hour: float) -> float | None:
        day, h = divmod(floor(hour), 24)
        risk = self._day_risk(day)
        return None if risk is None or h >= len(risk[2]) else risk[2][h]

    def risk_at(self, hour: float) -> float | None:
        return 1.0 if self.warned(hour) else self._modelled_risk(hour)

    def _plan_risk(self, hour: float) -> float:
        risk = self.risk_at(hour)
        if risk is not None:
            return risk
        last = date.fromisoformat(max(self._days))
        return self.risk_at((last - self.day0).days * 24 + floor(hour) % 24) or 0.0

    # places

    def _village(self, spot: dict, people: int) -> Village:
        rng = self._rng
        vid = spot["id"]
        share = rng.uniform(*LOCAL_SHARE)
        v = Village(
            vid, spot["name"], spot["name_hi"], spot["lat"], spot["lon"], people,
            animals=round(people * rng.uniform(0.3, 0.7)), capacity_l=0, level_l=0, level_sd=0, true_l=0,
            contacts=[f"9{rng.randrange(6, 10)}xxxxxx{n:02d}" for n in rng.sample(range(100), CONTACTS)],
            local_share=round(LOCAL_SHARE_FIXED.get(vid, share), 3),
        )
        use = tank.daily_use(v, self.tmax(0))
        v.capacity_l = float(max(TANK_MIN_L, round(TANK_DAYS * use, -3)))
        hours = rng.uniform(*OPENING_HOURS)
        hours = LANELA_HOURS if vid == "lanela" else hours
        v.level_l = min(0.95 * v.capacity_l, use * hours / 24)
        v.level_sd = 0.12 * v.capacity_l
        v.true_l = v.level_l * rng.uniform(0.9, 1.1)
        return v

    def _build_places(self) -> None:
        places, census = self.geo.places, _census()
        self.villages = {
            s["id"]: self._village(s, census[s["id"]]["people_2011"] or census[s["id"]]["assumed_people"])
            for s in places["villages"]
        }
        self.off_road = self._village(places["off_road"], OFF_ROAD_PEOPLE)
        self.use_factor = {vid: self._rng.uniform(0.9, 1.1) for vid in self.villages}
        self.wells = {
            s["id"]: Well(s["id"], s["name"], s["lat"], s["lon"], SAFE_L_DAY[s["id"]]) for s in places["wells"]
        }
        self.tankers = {f"K{i}": Tanker(f"K{i}", f"RJ99 GA {i:04d}", TANKER_L) for i in range(1, TANKERS + 1)}

    def village(self, village_id: str) -> Village:
        return self.off_road if village_id == self.off_road.id else self.villages[village_id]

    def well_name(self, well_id: str) -> str:
        return self.wells[well_id].name

    def road_gap_m(self, village_id: str) -> float:
        return self.geo.gap_m[village_id]

    def route(self, well_id: str, village_id: str, risk: float = 0.0):
        return self.geo.route(well_id, village_id, risk)

    def open_route(self, well_id: str, village_id: str, risk: float = 0.0):
        """As route, but around roads reported closed. Bills are checked on the full map."""
        return self.geo.route(well_id, village_id, risk, self.closed)

    def safe_l(self, well_id: str) -> float:
        """The well's daily limit as it stands now."""
        well = self.wells[well_id]
        return well.safe_l_day * self.well_cut.get(well_id, 1.0) if well.power else 0.0

    def metered_l(self, well_id: str, day: int) -> float | None:
        return None if day > self.now_h // 24 else self.meter.get((well_id, day), 0.0)

    def heard_h(self, bill: Bill, i: int) -> float:
        heard = self.heard.get(bill.id, [])
        return heard[i] if i < len(heard) else self.now_h

    # opening bills

    def _nearest_well(self, village_id: str) -> str:
        routes = {w: self.route(w, village_id) for w in self.wells}
        return min((w for w in routes if routes[w]), key=lambda w: routes[w].minutes)

    def _open_slot(self, well_id: str, village_id: str, tanker: str, busy) -> tuple[float, float]:
        """A past window, yesterday or today, long enough for the road, with no closed hour in it."""
        need = ceil((2 * self.route(well_id, village_id).minutes + 60 * (FILL_H + UNLOAD_H)) / 5) * 5 / 60
        for day in (-1, 0, -2, -3, -4, -5, -6):
            start = day * 24 + 6.0
            while start + need <= min(self.now_h, day * 24 + 20):
                end = start + need
                clear = all((self._modelled_risk(h) or 0) < CLOSE_AT for h in warning_hours(start, end))
                if clear and all(end <= a or start >= b for a, b in busy[tanker]):
                    busy[tanker].append((start, end))
                    return start, end
                start += 0.5
        start = -24 + 6.0
        return start, start + need

    def _build_opening_bills(self) -> None:
        near = sorted(
            (v for v in self.villages if v != "lanela"),
            key=lambda v: self.route(self._nearest_well(v), v).minutes,
        )
        busy, drafts = defaultdict(list), []

        def draft(village_id, tanker, kind, litres=TANKER_L, well=None, start=None, end=None, **vehicle):
            well = well or self._nearest_well(village_id)
            if start is None:
                start, end = self._open_slot(well, village_id, tanker, busy)
            km = self.route(well, village_id).km
            reg = vehicle.get("reg") or self.tankers[tanker].reg
            drafts.append(
                {
                    "kind": kind, "reg": reg, "vehicle_class": vehicle.get("vehicle_class", "tanker"),
                    "well_id": well, "village_id": village_id, "start_h": start, "end_h": end,
                    "litres": float(litres), "rupees": float(round((1500 + 1000 * min(1, km / 80)) / 50) * 50),
                }
            )
            return drafts[-1]

        # the trap: possible on every count on paper, drawn at the well, never poured in Lanela
        draft("lanela", "K1", "no_water", start=12.5, end=14.0)
        busy["K1"].append((12.5, 14.0))
        for i, village_id in enumerate(near[:7]):
            draft(village_id, f"K{2 + i % 4}", "confirmed")
        for i, village_id in enumerate(near[7:9]):
            draft(village_id, f"K{4 + i}", "waiting")
        draft("bhadasar", "K6", "motorcycle", reg="RJ99 SM 4021", vehicle_class="motorcycle")
        short = draft("ramgarh", "K7", "too_fast")
        short["end_h"] = short["start_h"] + 0.5
        first = draft("mokla", "K8", "overlap_first")
        draft(
            "parewar", "K8", "overlap", well=first["well_id"],
            start=first["start_h"] + 0.5, end=first["end_h"] + 1.0,
        )
        draft(self.off_road.id, "K7", "no_road")

        for n, d in enumerate(sorted(drafts, key=lambda d: (d["start_h"], d["village_id"])), 1):
            kind = d.pop("kind")
            truth = "honest" if kind in ("confirmed", "waiting", "overlap_first") else kind
            bill = Bill(f"B-{n:02d}", truth=truth, **d)
            if kind in ("confirmed", "waiting", "no_water", "overlap_first"):
                self.meter[bill.well_id, int(bill.start_h // 24)] += bill.litres
            if kind == "no_water":
                self.hero_bill_id = bill.id
            if kind == "confirmed":
                contact = self._order(bill.id, bill.village_id)[0]
                bill.answer = Answer("yes", "half" if n % 2 else "full", "yes", 0.95, contact=contact)
                bill.answers = [bill.answer]
                self.tried[bill.id] = [contact]
                self.heard[bill.id] = [bill.end_h + 0.5]
                self.credited[bill.id] = 0.0  # this water is already in the opening level
            self.bills.append(bill)
            self._file(bill)
        for well in self.wells.values():
            well.pumped_l = self.meter.get((well.id, 0), 0.0)
        self._settle()

    # calls, verdicts and decisions

    def _bill(self, bill_id: str) -> Bill:
        for b in self.bills:
            if b.id == bill_id:
                return b
        raise KeyError(bill_id)

    def _order(self, bill_id: str, village_id: str) -> list[str]:
        contacts = list(self.village(village_id).contacts)
        random.Random(f"{self.seed}:{bill_id}:contacts").shuffle(contacts)
        return contacts

    def next_contact(self, bill_id: str) -> str | None:
        """A contact not yet tried for this bill, or None after three attempts."""
        bill = self._bill(bill_id)
        if len(bill.answers) + bill.missed_calls >= MAX_ATTEMPTS:
            return None
        return next((c for c in self._order(bill.id, bill.village_id) if c not in self.tried[bill.id]), None)

    def record_answer(self, bill_id: str, answer: Answer) -> dict:
        bill = self._bill(bill_id)
        if not answer.contact:
            answer.contact = self.next_contact(bill_id) or self._order(bill.id, bill.village_id)[-1]
        if answer.contact not in self.tried[bill.id]:
            self.tried[bill.id].append(answer.contact)
        bill.answer = answer
        bill.answers.append(answer)
        self.heard[bill.id].append(self.now_h)
        ledger.append(
            self.ledger,
            "call",
            {
                "bill": bill.id, "contact": answer.contact, "arrived": answer.arrived, "fill": answer.fill,
                "clean": answer.clean, "confidence": round(answer.confidence, 3), "at_h": self.now_h,
            },
        )
        self._settle()  # credit or take back the load first, then listen to the level
        if answer.confidence >= CONFIDENT and bill.village_id in self.villages:
            tank.hear(self.villages[bill.village_id], answer.fill, learn=True)
        self.version += 1
        return self.bill_detail(bill_id)

    def record_missed(self, bill_id: str) -> dict:
        bill = self._bill(bill_id)
        contact = self.next_contact(bill_id)
        if contact:
            self.tried[bill.id].append(contact)
        bill.missed_calls += 1
        ledger.append(self.ledger, "missed", {"bill": bill.id, "contact": contact, "at_h": self.now_h})
        self._settle()
        self.version += 1
        return self.bill_detail(bill_id)

    def decide(self, bill_id: str, action: str, note: str = "") -> None:
        if action not in ("clear", "hold"):
            raise ValueError("action must be clear or hold")
        bill = self._bill(bill_id)
        self.decisions[bill.id] = (action, note)
        ledger.append(self.ledger, "decide", {"bill": bill.id, "action": action, "note": note, "at_h": self.now_h})
        self._settle()
        self.version += 1

    def _file(self, bill: Bill) -> None:
        keys = ("id", "reg", "well_id", "village_id", "start_h", "end_h", "litres", "rupees")
        ledger.append(self.ledger, "bill", {k: getattr(bill, k) for k in keys})

    def _checks(self, bill: Bill):
        return run_checks(bill, self.bills, self)

    def _settle(self) -> None:
        """Recompute every verdict. Water counts in the estimate only while the bill is cleared: by the village,
        or by an engineer, whose word leaves more doubt about the level."""
        for bill in self.bills:
            result = verdict(self._checks(bill))
            if self._verdicts.get(bill.id, ("",))[0] != result[0]:
                ledger.append(self.ledger, "verdict", {"bill": bill.id, "verdict": result[0], "why": result[1]})
            self._verdicts[bill.id] = result
            village = self.villages.get(bill.village_id)
            if village is None:
                continue
            paid = self._status(bill) == "cleared"
            if paid and result[0] != "pay" and bill.id not in self.doubted:
                self.doubted.add(bill.id)
                village.level_sd = hypot(village.level_sd, UNHEARD_ERR * bill.litres)
            if paid and bill.id not in self.credited:
                before = village.level_l
                tank.deliver(village, bill.litres)
                self.credited[bill.id] = village.level_l - before
            elif not paid and bill.id in self.credited:
                village.level_l = max(0.0, village.level_l - self.credited.pop(bill.id))

    def _status(self, bill: Bill) -> str:
        if bill.id in self.decisions:
            return "cleared" if self.decisions[bill.id][0] == "clear" else "held"
        return {"pay": "cleared", "hold": "held", "call": "waiting"}[self._verdicts[bill.id][0]]

    def _another_call(self, bill: Bill) -> bool:
        if bill.id in self.decisions or self.next_contact(bill.id) is None:
            return False
        said = [a.arrived for a in bill.answers if a.confidence >= CONFIDENT and a.arrived != "unsure"]
        return self._verdicts[bill.id][0] == "call" or said == ["no"]

    def _bill_row(self, bill: Bill) -> dict:
        outcome, why = self._verdicts[bill.id]
        action, note = self.decisions.get(bill.id, (None, ""))
        return public(bill) | {
            "village_name": self.village(bill.village_id).name,
            "well_name": self.well_name(bill.well_id),
            "status": self._status(bill),
            "verdict": outcome,
            "why": why,
            "decision": action,
            "note": note,
            "another_call": self._another_call(bill),
        }

    def bill_detail(self, bill_id: str) -> dict:
        bill = self._bill(bill_id)
        row = self._bill_row(bill)
        route = self.route(bill.well_id, bill.village_id)
        return {
            "bill": row,
            "checks": [public(c) for c in self._checks(bill)],
            "verdict": row["verdict"],
            "why": row["why"],
            "status": row["status"],
            "route": public(route) if route else None,
            "calls": [public(a) | {"heard_h": self.heard_h(bill, i)} for i, a in enumerate(bill.answers)],
            "missed_calls": bill.missed_calls,
            "next_contact": self.next_contact(bill_id),
            "another_call": row["another_call"],
        }

    # plan, warnings and time

    def plan_for(self, villages=None, keep=None):
        """A plan for these villages (all of them by default) around the trips in keep, which do not move.
        Nothing is changed: the caller decides whether to use it."""
        if keep is None:
            keep = [t for t in self.planned if t.approved and self._back(t) > self.now_h]
        pending, busy, fills, booked = defaultdict(float), defaultdict(list), defaultdict(list), dict(self.meter)
        for t in keep:
            done, start = self._progress.get(t.id, ()), t.depart_h - FILL_H
            if "arrive" not in done:
                pending[t.village_id] += t.litres
            if "fill" not in done:
                key = (t.well_id, int(start // 24))
                booked[key] = booked.get(key, 0.0) + t.litres
                fills[t.well_id].append((start, start + FILL_H))
            busy[t.tanker_id].append((start, self._back(t)))
        wells = [copy.copy(w) for w in self.wells.values()]
        for w in wells:
            w.safe_l_day = self.safe_l(w.id)
        return allocate.make_plan(
            now_h=self.now_h,
            villages=list(self.villages.values()) if villages is None else [self.villages[v] for v in villages],
            wells=wells,
            tankers=list(self.tankers.values()),
            tmax=self.tmax,
            risk=self._plan_risk,
            route=self.open_route,
            day0=self.day0,
            pending=pending,
            busy=busy,
            pumped=booked,
            fills=fills,
            down=self.down,
            first_id=self._next_trip,
            warned=self.warned,
            version=self.plan_version + 1,
        )

    def use_plan(self, out, keep, why: str = "") -> None:
        """Make out the current plan, beside the trips in keep."""
        self.plan_version += 1
        self._next_trip += len(out.trips)
        self.planned = keep + out.trips
        self.waiting = out.waiting
        self.plan_info = {"objective": out.objective, "use": out.use, "short": out.short}
        body = {"trips": [t.id for t in out.trips], "at_h": self.now_h}
        ledger.append(self.ledger, "plan", body | ({"version": self.plan_version, "why": why} if why else {}))
        self.version += 1

    def make_plan(self) -> None:
        keep = [t for t in self.planned if t.approved and self._back(t) > self.now_h]
        self.use_plan(self.plan_for(keep=keep), keep)

    def approve(self, trip_id: str) -> None:
        trip = next((t for t in self.planned if t.id == trip_id and not t.approved), None)
        if trip is None:
            raise KeyError(trip_id)
        trip.approved = True
        self._progress[trip.id] = set()
        ledger.append(
            self.ledger,
            "approve",
            {"trip": trip.id, "village": trip.village_id, "well": trip.well_id, "at_h": self.now_h},
        )
        self.version += 1

    def _back(self, trip) -> float:
        return trip.arrive_h + UNLOAD_H + trip.route.minutes / 60

    def _in_warning(self, trip) -> bool:
        return any(self.warned(h) for h in warning_hours(trip.depart_h - FILL_H, self._back(trip)))

    def _replan_if_open(self) -> None:
        if self.auto and (self.waiting or any(not t.approved for t in self.planned)):
            self.make_plan()

    def add_warning(self, from_h: float, to_h: float) -> None:
        if not (from_h < to_h and to_h - from_h <= 72):
            raise ValueError("a warning needs a start before its end, at most 72 hours apart")
        self.warnings.append((float(from_h), float(to_h)))
        ledger.append(self.ledger, "warning", {"from_h": from_h, "to_h": to_h, "at_h": self.now_h})
        self._settle()
        self._replan_if_open()
        self.version += 1

    def clear_warnings(self) -> None:
        self.warnings = []
        ledger.append(self.ledger, "warning", {"cleared": True, "at_h": self.now_h})
        self._settle()
        self._replan_if_open()
        self.version += 1

    def set_well_power(self, well_id: str, on: bool) -> None:
        self.wells[well_id].power = bool(on)
        ledger.append(self.ledger, "power", {"well": well_id, "on": bool(on), "at_h": self.now_h})
        self._replan_if_open()
        self.version += 1

    def tick(self, hours: int) -> None:
        if not 1 <= hours <= 24:
            raise ValueError("hours must be from 1 to 24")
        for _ in range(int(hours * 2)):
            heat = self.tmax(int(self.now_h // 24))
            for vid, v in self.villages.items():
                v.true_l = max(0.0, v.true_l - tank.base_use(v, heat) * self.use_factor[vid] * 0.5 / 24)
                tank.advance(v, 0.5, heat)
            self.now_h += 0.5
            self._run_trips()
            self.after_step()
        self.planned = [t for t in self.planned if t.approved or t.depart_h - FILL_H >= self.now_h]
        today = int(self.now_h // 24)
        for well in self.wells.values():
            well.pumped_l = self.meter.get((well.id, today), 0.0)
        self._settle()
        self.version += 1

    def _run_trips(self) -> None:
        for t in list(self.planned):
            if not t.approved:
                continue
            if "fill" not in self._progress[t.id] and t.depart_h - FILL_H <= self.now_h and (why := self.blocked(t)):
                if self.now_h % 24 >= DAY_END:  # held for the engineer all day, and the day is over
                    self.lose(t, why)
                continue
            done, start, back = self._progress[t.id], t.depart_h - FILL_H, self._back(t)
            if "fill" not in done and start <= self.now_h:
                wait = 60 * max(0.0, self.tanker_back.get(t.tanker_id, 0.0) - start)
                late = self.late(t) + wait
                if late:
                    t.late_min += late
                    t.depart_h += late / 60
                    t.arrive_h += late / 60
                    back = self._back(t)
                self.tanker_back[t.tanker_id] = back
                self.meter[t.well_id, int(start // 24)] += t.litres
                done.add("fill")
            if "arrive" not in done and t.arrive_h <= self.now_h:
                village = self.villages[t.village_id]
                village.true_l = min(village.capacity_l, village.true_l + t.litres)
                done.add("arrive")
            if "bill" not in done and back <= self.now_h:
                km = t.route.km
                bill = Bill(
                    f"B-{len(self.bills) + 1:02d}", self.tankers[t.tanker_id].reg, "tanker", t.well_id,
                    t.village_id, start, back, t.litres, float(round((1500 + 1000 * min(1, km / 80)) / 50) * 50),
                )
                self.bills.append(bill)
                self._file(bill)
                done.add("bill")

    def lose(self, trip, why: str) -> None:
        """An approved trip that did not finish. No water is counted and no bill is filed."""
        self.planned = [t for t in self.planned if t.id != trip.id]
        self.lost.append({"id": trip.id, "tanker_id": trip.tanker_id, "village_id": trip.village_id,
                          "well_id": trip.well_id, "litres": trip.litres, "at_h": self.now_h, "why": why})
        ledger.append(self.ledger, "lost", {"trip": trip.id, "why": why, "at_h": self.now_h})

    # what the screens read

    def stamp(self, hour: float) -> str:
        at = datetime.combine(self.day0, datetime.min.time()) + timedelta(hours=hour)
        return at.isoformat(timespec="minutes")

    def storm_window(self) -> dict | None:
        """The next run of road-closing hours within two days."""
        start = floor(self.now_h)
        first = next((h for h in range(start, start + 48) if self._plan_risk(h) >= CLOSE_AT), None)
        if first is None:
            return None
        end = first
        while end < start + 72 and self._plan_risk(end) >= CLOSE_AT:
            end += 1
        marked = any(self.warned(h) for h in range(first, end))
        return {
            "from_h": first,
            "to_h": end,
            "from": self.stamp(first),
            "to": self.stamp(end),
            "peak": round(max(self._plan_risk(h) for h in range(first, end)), 3),
            "source": MARKED if marked else WINDY,
        }

    def state(self) -> dict:
        today = int(self.now_h // 24)
        heat = self.tmax(today)
        first = floor(self.now_h)
        villages = []
        for v in self.villages.values():
            last = max(
                (self.heard_h(b, i) for b in self.bills if b.village_id == v.id for i in range(len(b.answers))),
                default=None,
            )
            villages.append(
                public(v)
                | {
                    "hours_left": round(tank.hours_left(v, heat), 2),
                    "p_dry_48h": round(tank.p_dry(v, 48, heat), 3),
                    "asked_h_ago": None if last is None else round(max(0.0, self.now_h - last), 1),
                }
            )
        bills = [self._bill_row(b) for b in self.bills]
        planned = []
        for t in self.planned:
            flag = None
            if t.approved and self._in_warning(t):
                flag = f"This approved trip now overlaps {MARKED}. It has not been moved."
            planned.append(trip_row(t) | {"flag": flag})
        booked = defaultdict(float)
        for t in self.planned:
            booked[t.well_id] += t.litres
        day = self._day_risk(today)
        held = [b for b in bills if b["status"] == "held"]
        winds = [self._wind.get(f"{self._date(h // 24)}T{h % 24:02d}:00") for h in range(first, first + 48)]
        return {
            "version": self.version,
            "now": self.stamp(self.now_h),
            "now_h": self.now_h,
            "day0": self.day0.isoformat(),
            "mode": self.mode,
            "notice": self.notice,
            "villages": villages,
            "wells": [public(w) | {"planned_l": booked[w.id]} for w in self.wells.values()],
            "tankers": [public(t) for t in self.tankers.values()],
            "planned": planned,
            "waiting": copy.deepcopy(self.waiting),
            "bills": bills,
            "warnings": [{"from_h": a, "to_h": b} for a, b in self.warnings],
            "risk_by_hour": [round(self._plan_risk(h), 3) for h in range(first, first + 48)],
            "gust_by_hour": [self._row(h // 24)["gusts"][h % 24] for h in range(first, first + 48)],
            "wind_dir_by_hour": winds,
            "storm": {"level": round(day[0], 3), "chance": round(day[1], 3)} if day else None,
            "totals": {
                "villages_dry_48h": sum(v["p_dry_48h"] > 0.5 for v in villages),
                "litres_planned": sum(t.litres for t in self.planned),
                "bills_held": len(held),
                "rupees_held": sum(b["rupees"] for b in held),
            },
        }

    def ledger_view(self) -> dict:
        return {"entries": copy.deepcopy(self.ledger), "first_break": ledger.first_break(self.ledger)}

    def tampered_view(self, index: int) -> dict:
        """A copy with one old entry edited, to show the chain breaking. The real ledger is untouched."""
        if not 0 <= index < len(self.ledger):
            raise IndexError(index)
        entries = copy.deepcopy(self.ledger)
        body = entries[index]["body"]
        if "rupees" in body:
            body["rupees"] += 1000
        else:
            body["edited"] = True
        return {"entries": entries, "first_break": ledger.first_break(entries)}
