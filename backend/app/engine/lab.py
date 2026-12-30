"""Fourteen days, three ways of running the tankers, on the same demand, storms and false trips.

rota        each village in turn from its nearest well, no storm awareness, every bill paid. When the next
            village no longer fits in the working day, the first one in line that does fit goes first
storm_rota  the same, but a trip is also only started if it can finish clear of the storm window
jal_sakshi  the demo's own planner each morning (same programme and scheduler), paper checks, village calls

What the numbers may be used for: both halves count. The three-day planner alone, taking every bill at its word,
cuts dry village-days by about two fifths against a rota; the calls that correct its water estimate cut them again
by more than half. The figures are in data/eval.json, lab.cases, with the first planner kept beside them.

Simplifications, stated so they can be challenged:
- The planner is the live one: solved as a linear programme, then rounded to whole loads. evals/eval_lab.py also
  reports the whole-number programme (exact_allocator) and the two-day planner of release 1 (first_planner).
- Each morning is planned on its own. Calls about a day's trips are resolved before the next morning.
- A storm day closes every road from 09:00 to 18:00 (ASSUMPTION). A tanker caught in it waits it out.
- Weather supplies only each day's temperature (20 May to 2 June 2026); storm days come from the setting.
- A false trip takes the tanker's time and pours nothing. It is one of six equal kinds. Four are held by a
  hard paper check (an overlapping claim also holds one honest trip of that day with it). "Never pumped" and
  "perfect paper" need the call; a never pumped load also leaves that well's day total short, so bills
  from that well that nobody answers are not cleared by the engineer.
- A bill that is held, disputed or left open stays unpaid and is not revisited.
- A call: each attempt is completed 48 percent of the time (S262, 47.8 percent with human callers), up to 3
  contacts, and a completed answer is wrong 11 percent of the time (ASSUMPTION). A yes settles it; a no
  asks a second resident.
"""
import random
from functools import cache

from . import allocate, dust, tank
from .checks import MAX_ATTEMPTS, METER_SLACK, c7, c8
from .geo import geo
from .plan import DAY_END, DAY_START, FILL_H, UNLOAD_H, make_plan
from .types import Answer, Bill, Tanker
from .world import TANKER_L, UNHEARD_ERR, World, _replay_weather

ARMS = ("rota", "storm_rota", "jal_sakshi")
PLANNED_ARMS = ("jal_sakshi", "planner_only")  # planner_only is for the evaluation: the planner, no calls
DAYS = 14
FIRST_DATE = "2026-05-20"
STORM_FROM, STORM_TO = 9.0, 18.0
COMPLETION, WRONG = 0.48, 0.11
KINDS = ("wrong_vehicle", "no_road", "too_fast", "overlapping", "never_pumped", "no_water")
PAPER_KINDS = ("wrong_vehicle", "no_road", "too_fast", "overlapping")  # a hard check holds these by itself
ENDS = ("cleared", "cleared_by_engineer", "unreached_open", "held", "disputed")
HELD = ("held_paper", "held_no", "held_c8")
HONEST = (*HELD, "disputed", "unreached_cleared", "unreached_open")
COUNTS = ("bills", *ENDS, *HELD, "honest_bills", *(f"honest_{k}" for k in HONEST))
RANGES = {"heat": (0, 5), "tankers": (4, 12), "storm_days": (0, 5), "false_rate": (0, 0.3)}


@cache
def _tmax() -> tuple[float, ...]:
    days = dust.daily_features(_replay_weather())
    dates = [d for d in sorted(days) if d >= FIRST_DATE]
    return tuple(days[d]["tmax"] for d in dates)


def _draw(*key) -> random.Random:
    """A random stream tied to what it decides, so every arm meets the same luck."""
    return random.Random(":".join(str(k) for k in key))


def rupees(km: float) -> float:
    return float(round((1500 + 1000 * min(1, km / 80)) / 50) * 50)


def _fill(share: float) -> str:
    return "little" if share < 0.325 else "half" if share < 0.725 else "full"


class _Heard:
    """What checks C7 and C8 ask of a world: the village, and a call made as the trip ends."""

    def __init__(self, village):
        self._village = village

    def village(self, village_id):
        return self._village

    def heard_h(self, bill, i):
        return bill.end_h


def _call(bill, contacts, delivered, share, key, completion, wrong, liars=frozenset(), second=True) -> None:
    """Up to three contacts. A yes settles it; a no asks a second resident. A liar says the opposite of what
    happened; anyone else may be wrong by chance. second=False stops at the first completed call."""
    order = list(contacts)
    _draw(*key, "order").shuffle(order)
    for attempt, contact in enumerate(order[:MAX_ATTEMPTS]):
        luck = _draw(*key, "call", attempt)
        if luck.random() >= completion:
            bill.missed_calls += 1
            continue
        flip = luck.random() < wrong
        if contact in liars:
            said, fill = not delivered, "little" if delivered else "half"
        else:
            said, fill = delivered != flip, _fill(share)
        answer = Answer("yes" if said else "no", fill, confidence=1.0, contact=contact)
        bill.answers.append(answer)
        bill.answer = answer
        if not second or said or len(bill.answers) > 1:
            break


def _outcome(bill: Bill, village, meter_matches: bool = True) -> str:
    """Where a bill that passed the hard paper checks ends up: cleared, engineer (nobody reached, cleared by
    hand), unreached_open (nobody reached and the well total does not match), disputed, held_no or held_c8."""
    said = c7(bill, [bill], None)
    if said.result == "fail":
        return "held_no"
    if said.result == "pass":
        return "held_c8" if c8(bill, [bill], _Heard(village)).result == "fail" else "cleared"
    if bill.answers:
        return "disputed"
    return "engineer" if meter_matches else "unreached_open"


class _Run:
    def __init__(self, arm, heat, tankers, storm_days, false_rate, seed, days, completion, wrong, kinds, whole,
                 planner="three_day", learn=True):
        self.whole, self.planner, self.learn = whole, planner, learn
        self.arm, self.heat, self.false_rate, self.seed, self.days = arm, heat, false_rate, seed, days
        self.completion, self.wrong, self.kinds = completion, wrong, kinds
        world = World(seed=seed)  # the demo's own villages, wells and opening levels
        self.villages, self.wells, self.use_factor = world.villages, world.wells, world.use_factor
        self.tankers = [Tanker(f"K{i}", f"RJ99 GA {i:04d}", TANKER_L) for i in range(1, tankers + 1)]
        self.geo = geo()
        self.storms = sorted(_draw(seed, "storm").sample(range(days), storm_days))
        self.nearest = {
            vid: min(self.wells, key=lambda w, v=vid: getattr(self.geo.route(w, v), "minutes", float("inf")))
            for vid in self.villages
        }
        self.queue = list(self.villages)
        self.dry = self.delivered = self.hours = self.paid_undelivered = self.over = self.held_honest = 0.0
        self.counts = dict.fromkeys(COUNTS, 0)
        self.partners, self.mismatch = set(), set()
        self.trip_keys, self.false_trips, self.frames = [], [], []

    def tmax(self, day: int) -> float:
        temps = _tmax()
        return temps[day % len(temps)] + self.heat

    def risk(self, hour: float) -> float:
        day, h = divmod(int(hour), 24)
        return 1.0 if day in self.storms and STORM_FROM <= h < STORM_TO else 0.0

    # how each arm schedules a day: (tanker, well, village, start hour of day, end hour of day, km)

    def _length(self, well: str, village: str) -> float:
        return FILL_H + UNLOAD_H + 2 * self.geo.route(well, village).minutes / 60

    def rota_day(self, day: int) -> list[tuple]:
        aware = self.arm == "storm_rota"
        storm = day in self.storms
        free = {t.id: DAY_START for t in self.tankers}
        trips = []
        while free:
            tanker = min(free, key=free.get)
            start = free[tanker]
            picked = None
            for n, village in enumerate(self.queue):
                well = self.nearest[village]
                end = start + self._length(well, village)
                clear = not (aware and storm and start < STORM_TO and end > STORM_FROM)
                if end <= DAY_END and clear:
                    picked = n, village, well, end
                    break
            if picked is None:
                if aware and storm and start < STORM_TO:
                    free[tanker] = STORM_TO
                else:
                    del free[tanker]
                continue
            n, village, well, end = picked
            self.queue.append(self.queue.pop(n))
            if storm and not aware and start < STORM_TO and end > STORM_FROM:
                end += STORM_TO - max(start, STORM_FROM)
            free[tanker] = end
            trips.append((tanker, well, village, start, end, self.geo.route(well, village).km))
        return trips

    def planned_day(self, day: int) -> list[tuple]:
        now = day * 24 + DAY_START
        plan = (allocate.make_plan if self.planner == "three_day" else make_plan)(
            now_h=now,
            villages=list(self.villages.values()),
            wells=list(self.wells.values()),
            tankers=self.tankers,
            tmax=self.tmax,
            risk=self.risk,
            route=lambda well, village, risk=0.0: self.geo.route(well, village),
            whole=self.whole,
        )
        trips = []
        for t in plan.trips:
            start = t.depart_h - FILL_H - day * 24
            if start >= 24:
                continue  # tomorrow is planned tomorrow
            end = t.arrive_h + UNLOAD_H + t.route.minutes / 60 - day * 24
            trips.append((t.tanker_id, t.well_id, t.village_id, start, end, t.route.km))
        return trips

    # one day of the world

    def day(self, day: int) -> None:
        trips = self.planned_day(day) if self.arm in PLANNED_ARMS else self.rota_day(day)
        heat = self.tmax(day)
        nth: dict[str, int] = {}
        events = []
        for tanker, well, village, start, end, km in sorted(trips, key=lambda t: (t[3], t[0])):
            nth[tanker] = nth.get(tanker, 0) + 1
            key = f"{day}:{tanker}:{nth[tanker]}"
            self.trip_keys.append(key)
            luck = _draw(self.seed, key, "false")
            kind = None
            if luck.random() < self.false_rate:
                kind = luck.choice(self.kinds)
                self.false_trips.append(key)
            self.hours += end - start
            events.append((end, key, well, village, start, km, kind))
        pumped = dict.fromkeys(self.wells, 0.0)
        for _, _, well, _, _, _, kind in events:
            if kind in (None, "no_water"):
                pumped[well] += TANKER_L
        self.over += sum(max(0.0, pumped[w] - self.wells[w].safe_l_day) for w in self.wells)

        self._paper_effects(events, pumped)
        dry = dict.fromkeys(self.villages, False)
        events.sort()
        done = 0
        for hour in range(24):
            for vid, v in self.villages.items():
                noise = _draw(self.seed, "use", day, vid).uniform(0.9, 1.1)
                want = tank.base_use(v, heat) * self.use_factor[vid] * noise / 24
                if want > v.true_l + 1e-6:
                    dry[vid] = True
                v.true_l = max(0.0, v.true_l - want)
                tank.advance(v, 1, heat)
            while done < len(events) and (events[done][0] <= hour + 1 or hour == 23):
                self.arrive(day, *events[done])
                done += 1
        self.dry += sum(dry.values())
        self.frames.append(
            {
                "day": day,
                "storm": day in self.storms,
                "villages": [
                    {"id": vid, "level": round(min(1.0, v.true_l / v.capacity_l), 3), "dry": dry[vid]}
                    for vid, v in self.villages.items()
                ],
            }
        )

    def _paper_effects(self, events, pumped) -> None:
        """What the day's paper does to honest trips: an overlapping claim drags its partner into C4, and a
        load billed but never drawn leaves the well total short (C5)."""
        honest = [e[1] for e in events if e[6] is None]
        self.partners = set()
        for e in events:
            free = [k for k in honest if k not in self.partners]
            if e[6] == "overlapping" and free:
                self.partners.add(_draw(self.seed, e[1], "partner").choice(free))
        claimed = dict.fromkeys(self.wells, 0.0)
        for _, key, well, _, _, _, kind in events:
            if kind not in PAPER_KINDS and key not in self.partners:
                claimed[well] += TANKER_L
        self.mismatch = {w for w in self.wells if claimed[w] > METER_SLACK * pumped[w]}

    def _end(self, end: str, honest: bool, price: float, detail: str | None = None) -> None:
        """Count where a bill ended up. detail is the reason, when it is not the end itself."""
        self.counts[end] += 1
        if detail:
            self.counts[detail] += 1
        if honest:
            reason = detail or end
            reason = {"cleared_by_engineer": "unreached_cleared"}.get(reason, reason)
            if reason != "cleared":
                self.counts[f"honest_{reason}"] += 1
            if end not in ("cleared", "cleared_by_engineer"):
                self.held_honest += price

    def arrive(self, day, end, key, well, village_id, start, km, kind) -> None:
        v = self.villages[village_id]
        if kind is None:
            poured = min(TANKER_L, v.capacity_l - v.true_l)
            v.true_l += poured
            self.delivered += poured
        price = rupees(km)
        honest = kind is None
        self.counts["bills"] += 1
        self.counts["honest_bills"] += honest
        if self.arm != "jal_sakshi":
            self.counts["cleared"] += 1
            if not honest:
                self.paid_undelivered += price
            if self.arm == "planner_only":
                tank.deliver(v, TANKER_L)  # with no calls the planner has to take every bill at its word
            return
        if kind in PAPER_KINDS or key in self.partners:
            self._end("held", honest, price, "held_paper")
            return
        bill = Bill(key, "", "tanker", well, village_id, day * 24 + start, day * 24 + end, TANKER_L, price)
        share = v.true_l / v.capacity_l
        _call(bill, v.contacts, kind != "no_water" and kind != "never_pumped", share, (self.seed, key),
              self.completion, self.wrong)
        outcome = _outcome(bill, v, well not in self.mismatch)
        # the same rule as World._settle: water counts only when cleared, and an engineer's word leaves doubt
        if outcome == "engineer":
            v.level_sd = (v.level_sd**2 + (UNHEARD_ERR * TANKER_L) ** 2) ** 0.5
        if outcome in ("cleared", "engineer"):
            tank.deliver(v, TANKER_L)
            self._end("cleared" if outcome == "cleared" else "cleared_by_engineer", honest, price)
            if not honest:
                self.paid_undelivered += price
        elif outcome in ("held_no", "held_c8"):
            self._end("held", honest, price, outcome)
        else:
            self._end(outcome, honest, price)
        for answer in bill.answers:
            tank.hear(v, answer.fill, self.learn)

    def result(self) -> dict:
        return {
            "metrics": {
                "village_days_dry": int(self.dry),
                "litres_per_tanker_hour": round(self.delivered / self.hours) if self.hours else 0,
                "rupees_paid_undelivered": round(self.paid_undelivered),
                "litres_over_limit": round(self.over),
                "rupees_held_honest": round(self.held_honest),
            },
            "days": self.frames,
            "counts": self.counts,
            "storm_days_at": self.storms,
            "trip_keys": self.trip_keys,
            "false_trips": self.false_trips,
        }


def simulate(
    arm: str,
    heat: float,
    tankers: int,
    storm_days: int,
    false_rate: float,
    seed: int,
    days: int = DAYS,
    completion: float = COMPLETION,
    wrong: float = WRONG,
    kinds: tuple[str, ...] = KINDS,
    whole: bool = False,
    planner: str = "three_day",
    learn: bool = True,
) -> dict:
    """One arm. The evaluation uses the call settings; kinds narrows what a false trip can be."""
    run = _Run(arm, heat, tankers, storm_days, false_rate, seed, days, completion, wrong, kinds, whole, planner, learn)
    for day in range(days):
        run.day(day)
    return run.result()


def run_lab(heat: float, tankers: int, storm_days: int, false_rate: float, seed: int, days: int = DAYS) -> dict:
    """All three arms for POST /api/lab. heat is degrees added to the daily high."""
    given = {"heat": heat, "tankers": tankers, "storm_days": storm_days, "false_rate": false_rate}
    for name, value in given.items():
        low, high = RANGES[name]
        if not low <= value <= high:
            raise ValueError(f"{name} must be from {low} to {high}")
    if not 1 <= days <= DAYS or storm_days > days:
        raise ValueError(f"days must be from 1 to {DAYS} and at least storm_days")
    arms = {arm: simulate(arm, seed=seed, days=days, **given) for arm in ARMS}
    return {
        "settings": given
        | {"seed": seed, "days": days, "call_completion": COMPLETION, "wrong_answers": WRONG,
           "storm_hours": [STORM_FROM, STORM_TO]},
        "storm_days_at": arms["rota"]["storm_days_at"],
        "arms": {a: {"metrics": r["metrics"], "days": r["days"]} for a, r in arms.items()},
    }
