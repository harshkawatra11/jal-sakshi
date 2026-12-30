"""The operations layer over one district: readings, plans with versions, events, recommendations and decisions.

World holds the district and moves time. Ops watches it, says what should happen next, and changes nothing that
needs a person until that person approves. Every method in COMMANDS can be stored and run again: the same commands
in the same order rebuild the same district.
"""
import random
from collections import defaultdict
from math import hypot

from . import decisions, ledger, outcomes, replan, simulate, tank, telemetry
from .forecast import Forecast, demand_parts, risk_score
from .lab import COMPLETION, WRONG, _fill
from .plan import FILL_H, clock, inr
from .types import Answer

SOURCES = {  # ASSUMPTION: error as a share of the tank
    "sensor": (0.03, "Level sensor"),
    "field": (0.06, "Field report"),
    "resident": (tank.CALL_ERR, "Resident on a call"),
    "delivery": (0.20, "Delivery record"),
}
CONFLICT_SD = 2.5  # a reading further than this from the estimate needs a second one
STEP_H = 3
CALL_FROM, CALL_TO = 7, 21  # ASSUMPTION: hours in which a village is called
KINDS = ("tanker_breakdown", "road_closed", "well_drop", "demand_rise", "delay")
COMMANDS = ("tick", "plan", "replan", "approve", "approve_plan", "reject_plan", "recommend", "observe", "report", "resolve", "warn",
            "clear_warnings", "power", "answer", "missed", "decide")


class Stale(ValueError):
    """The plan has moved on since the engineer looked."""


def lateness(seed: int, trip) -> float:
    """SIMULATED: how late a trip starts, found out only as it starts."""
    luck = random.Random(f"{seed}:{trip.id}:{trip.version}:late")
    x = luck.random()
    return float(luck.choice((0, 0, 5, 5, 10)) if x < 0.72 else luck.choice((15, 20, 25, 30, 35)) if x < 0.94
                 else luck.choice((50, 65, 80)))


class Ops:
    def __init__(self, world):
        self.world = world
        self.opened_h = world.now_h
        world.auto = False
        world.late = lambda t: lateness(world.seed, t)
        world.after_step = self._after_step
        world.blocked = self._blocked
        self.readings: list[dict] = []
        self.events: list[dict] = []
        self.log: list[dict] = []  # who decided what
        self.done: list[dict] = []
        self.plans: list[dict] = []
        self.proposal: dict | None = None
        self.closed_since: dict = {}
        self.extra: set[str] = set()  # villages whose need has risen since the last plan
        self.rejected: dict[str, int] = {}
        self._finished: set[str] = set()
        self._opening_bills = {b.id for b in world.bills}  # these wait for the person at the desk
        self._proposals = 0
        self._cause = ""
        self._ask = False  # a new proposal is wanted
        self._cached: tuple | None = None
        self.written: dict = {}  # how much of each record the store already has
        self._biggest = max(v.people for v in world.villages.values())
        self._opening_readings()
        self._plan("Opening plan for the next three days")

    def use_l_day(self, v) -> float:
        return tank.daily_use(v, self.world.tmax(int(self.world.now_h // 24)))

    # readings

    def _opening_readings(self) -> None:
        w = self.world
        luck = random.Random(f"{w.seed}:opening readings")
        rows = []
        for v in w.villages.values():
            source = luck.choices(("resident", "field", "delivery"), (6, 3, 2))[0]
            ago = luck.uniform(2, 20)
            share = min(1.0, (v.level_l + tank.daily_use(v, w.tmax(0)) * ago / 24) / v.capacity_l)
            rows.append((w.now_h - ago, v, source, share, luck.gauss(0, SOURCES[source][0] * 0.6)))
        for at_h, v, source, share, error in sorted(rows, key=lambda r: r[0]):
            self._keep(v, source, share, at_h, 1.0, share - error, used=True, simulated=True)

    def _keep(self, v, source, share, at_h, confidence, expected, used, method="", simulated=False) -> dict:
        err, name = SOURCES[source]
        row = {
            "id": f"O-{len(self.readings) + 1:03d}", "village_id": v.id, "source": source, "method": method or name,
            "share": round(share, 3), "level_l": round(share * v.capacity_l), "sd_l": round(err * v.capacity_l),
            "at_h": round(at_h, 2), "confidence": round(confidence, 2), "expected_share": round(expected, 3),
            "error": round(share - expected, 3), "used": used, "simulated": simulated,
        }
        self.readings.append(row)
        return row

    def observe(self, village_id: str, source: str, share: float, method: str = "", confidence: float = 1.0) -> dict:
        w = self.world
        v = w.villages[village_id]
        if source not in SOURCES or not 0 <= share <= 1 or not 0 < confidence <= 1:
            raise ValueError("a reading needs a known source, a level from 0 to 1 and a confidence")
        sd = SOURCES[source][0] * v.capacity_l / max(confidence, 0.3)
        litres, expected = share * v.capacity_l, v.level_l / v.capacity_l
        gap = abs(litres - v.level_l)
        waiting = next((e for e in self.events if e["kind"] == "conflict" and e["target"] == v.id
                        and e["status"] == "open"), None)
        odd = gap > CONFLICT_SD * hypot(v.level_sd, sd)
        if waiting:
            first = next(r for r in self.readings if r["id"] == waiting["reading"])
            agrees = abs(litres - first["level_l"]) <= 2 * hypot(sd, first["sd_l"])
            if agrees and odd:
                tank.observe(v, first["level_l"], first["sd_l"])
                first["used"] = True
            waiting["status"] = "handled"
            waiting["outcome"] = ("A second reading agreed, so the estimate moved." if agrees and odd
                                  else "The second reading did not agree with the first, so the first was set aside.")
            odd = False
        row = self._keep(v, source, share, w.now_h, confidence, expected, used=not odd, method=method)
        ledger.append(w.ledger, "reading", {k: row[k] for k in ("id", "village_id", "source", "share", "at_h")})
        if odd:
            self._event(
                "conflict", v.id, f"{SOURCES[source][1]} at {v.name} does not fit",
                f"The reading says {100 * share:.0f}% full, the estimate said {100 * expected:.0f}%.",
                severity="minor", by="console", reading=row["id"],
            )
        else:
            tank.observe(v, litres, sd, learn=True)
            self._rethink(v.id)
        w.version += 1
        return row

    # plans

    def _record(self, out, why: str, by: str, changes=(), scope: str = "all", impact=None) -> None:
        w = self.world
        trips = w.planned
        self.plans.append({
            "version": w.plan_version, "at_h": w.now_h, "why": why, "by": by, "scope": scope,
            "trips": len(trips), "new_trips": len(out.trips), "litres": sum(t.litres for t in trips),
            "villages": len({t.village_id for t in trips}), "objective": out.objective, "short": out.short,
            "changes": list(changes)[:60], "changed": len(changes), "impact": impact,
        })

    def _plan(self, why: str, by: str = "console") -> None:
        """Plan every open trip again. Approved trips stay as they are."""
        w = self.world
        old = [t for t in replan.active(w) if not t.approved]
        keep = [t for t in replan.active(w) if t.approved]
        out = w.plan_for(keep=keep)
        changes = replan.diff(w, old, out.trips, {}) if self.plans else []
        w.use_plan(out, keep, why)
        self._record(out, why, by, changes)

    def _rethink(self, village_id: str) -> None:
        """New knowledge about one village: plan its open trips again and leave every other trip alone."""
        w = self.world
        old = [t for t in replan.active(w) if t.village_id == village_id and not t.approved]
        keep = [t for t in replan.active(w) if t not in old]
        out = w.plan_for(villages=[village_id], keep=keep)
        changes = replan.diff(w, old, out.trips, {})
        if not changes:
            return
        waiting = [x for x in w.waiting if x["village_id"] != village_id]
        info = w.plan_info
        name = w.villages[village_id].name
        w.use_plan(out, keep, f"New reading from {name}")
        w.waiting = waiting + out.waiting
        w.plan_info = info | {"short": [s for s in info.get("short", ()) if s["village_id"] != village_id] + out.short,
                              "use": info.get("use", {}) | {"wells": self._well_days()}}
        self._record(out, f"New reading from {name}", "console", changes, scope="affected")

    def _well_days(self) -> list[dict]:
        w = self.world
        today = int(w.now_h // 24)
        booked = defaultdict(float)
        for t in replan.active(w):
            if not replan.started(w, t):
                booked[t.well_id, int((t.depart_h - FILL_H) // 24)] += t.litres
        return [{"well_id": k, "day": d, "used_l": w.meter.get((k, d), 0.0) + booked[k, d], "limit_l": w.safe_l(k)}
                for k in w.wells for d in range(today, today + 3)]

    def plan(self) -> None:
        self._plan("Planned again on request", "engineer")

    def replan(self) -> None:
        """Look again at what no longer works and offer the smallest change that mends it."""
        self._ask, self._cause = True, self._cause or "Checked on request"
        self._settle_events()
        self.world.version += 1

    def approve(self, trip_ids: list[str]) -> None:
        w = self.world
        open_ids = {t.id for t in w.planned if not t.approved}
        wanted = list(dict.fromkeys(trip_ids))
        if not wanted or not open_ids.issuperset(wanted):
            raise Stale("The plan has changed. Look at it again before you approve.")
        for trip_id in wanted:
            w.approve(trip_id)
        names = sorted({w.villages[t.village_id].name for t in w.planned if t.id in wanted})
        self._decided("approved", f"{len(wanted)} trip{'s' if len(wanted) > 1 else ''} for {', '.join(names[:3])}"
                      + (f" and {len(names) - 3} more" if len(names) > 3 else ""), level="L1")

    def approve_plan(self, version: int) -> None:
        if version != self.world.plan_version:
            raise Stale("A newer plan is in force. Look at it before you approve.")
        self.approve([t.id for t in self.world.planned if not t.approved])

    def reject_plan(self, version: int, note: str = "") -> None:
        w = self.world
        if version != w.plan_version:
            raise Stale("A newer plan is in force. Look at it before you reject.")
        n = sum(not t.approved for t in w.planned)
        w.planned = [t for t in w.planned if t.approved]
        self._decided("rejected", f"{n} open trips of plan {version}", note=note)
        w.version += 1

    # events

    def _event(self, kind, target, title, detail, severity, by="engineer", **more) -> dict:
        row = {"id": f"E-{len(self.events) + 1:02d}", "kind": kind, "target": target, "title": title, "detail": detail,
               "severity": severity, "by": by, "at_h": self.world.now_h, "status": "open", "outcome": "", "affected": [],
               } | more
        self.events.append(row)
        ledger.append(self.world.ledger, "event", {"id": row["id"], "kind": kind, "target": target, "at_h": row["at_h"]})
        return row

    def report(self, kind: str, target: str, value: float = 0.0, hours: float = 24.0) -> dict:
        """Something happened in the field. value is the well's share left, the rise in demand or minutes late."""
        w, now = self.world, self.world.now_h
        if kind not in KINDS:
            raise ValueError("unknown event")
        if kind == "tanker_breakdown":
            tanker = w.tankers[target]
            w.down[target] = [*w.down.get(target, ()), (now, now + hours)]
            title, detail = f"{target} has broken down", f"{tanker.reg} is off the road for {hours:.0f} hours."
            for t in list(w.planned):
                if t.tanker_id == target and replan.started(w, t) and "arrive" not in w._progress[t.id]:
                    w.lose(t, f"{target} broke down on the way")
                    self.extra.add(t.village_id)
        elif kind == "road_closed":
            village = w.villages[target]
            piece = simulate.close_piece(w, target)
            if piece is None:
                raise ValueError("no open road to close")
            w.closed = w.closed | {piece}
            self.closed_since[piece] = w.plan_version
            title, detail = f"Road to {village.name} is closed", "The tankers need another way round."
        elif kind == "well_drop":
            well = w.wells[target]
            left = min(max(value, 0.0), 1.0)
            w.well_cut[target] = left
            title = f"{well.name} gives less water"
            detail = f"Its safe limit falls from {inr(well.safe_l_day)} to {inr(w.safe_l(target))} litres a day."
            piece = None
        elif kind == "demand_rise":
            village = w.villages[target]
            village.surge *= 1 + min(max(value, 0.0), 1.0)
            self.extra.add(target)
            title, detail = f"{village.name} is using more", f"Daily use is up {100 * value:.0f}% until further notice."
        else:
            trip = next((t for t in w.planned if t.id == target and t.approved), None)
            if trip is None:
                raise KeyError(target)
            trip.late_min += value
            trip.depart_h += value / 60
            trip.arrive_h += value / 60
            title, detail = f"{trip.id} is {value:.0f} minutes late", f"{trip.tanker_id} reports a delay."
            self._shift()
        event = self._event(kind, target, title, detail, "minor", hours=hours, value=value,
                            piece=list(piece) if kind == "road_closed" else None)
        self._ask = True
        self._cause = title
        w.version += 1
        self._settle_events()
        return event

    def resolve(self, event_id: str) -> None:
        """The cause has gone. Capacity comes back at once; trips move only if the engineer plans again."""
        w = self.world
        e = next((e for e in self.events if e["id"] == event_id), None)
        if e is None:
            raise KeyError(event_id)
        if e["kind"] == "tanker_breakdown":
            w.down.pop(e["target"], None)
        elif e["kind"] == "road_closed":
            piece = tuple(e["piece"])
            w.closed = w.closed - {piece}
            self.closed_since.pop(piece, None)
        elif e["kind"] == "well_drop":
            w.well_cut.pop(e["target"], None)
        elif e["kind"] == "demand_rise":
            w.villages[e["target"]].surge = 1.0
        elif e["kind"] == "storm_warning":
            w.warnings = []
        e["status"], e["outcome"] = "closed", "Marked as over by the engineer."
        self._ask = bool(self.proposal)
        w.version += 1
        self._settle_events()

    def warn(self, from_h: float, to_h: float) -> None:
        self.world.add_warning(from_h, to_h)
        self._event("storm_warning", "", "Storm warning marked",
                    f"Unpaved roads count as closed from {clock(from_h)} to {clock(to_h)}.", "minor")
        self._ask, self._cause = True, "Storm warning marked"
        self._settle_events()

    def clear_warnings(self) -> None:
        self.world.clear_warnings()
        for e in self.events:
            if e["kind"] == "storm_warning" and e["status"] != "closed":
                e["status"], e["outcome"] = "closed", "Warning lifted."
        self._ask = bool(self.proposal)
        self._settle_events()

    def power(self, well_id: str, on: bool) -> None:
        w = self.world
        w.set_well_power(well_id, on)
        name = w.wells[well_id].name
        if on:
            for e in self.events:
                if e["kind"] == "power_cut" and e["target"] == well_id and e["status"] != "closed":
                    e["status"], e["outcome"] = "closed", "Power is back."
        else:
            self._event("power_cut", well_id, f"No power at {name}", "Nothing can be filled there.", "minor")
        self._ask, self._cause = True, f"No power at {name}" if not on else f"Power is back at {name}"
        self._settle_events()

    def _settle_events(self) -> None:
        """After a change: does the plan still hold, and if not, what is the smallest change that mends it?"""
        w = self.world
        if not self._ask:
            return
        self._ask = False
        bad = replan.broken(w, self.closed_since)
        fresh = [e for e in self.events if e["status"] == "open" and e["kind"] != "conflict"]
        if not bad and not self.extra:
            self.proposal = None
            for e in fresh:
                e["status"], e["outcome"] = "handled", e["outcome"] or ("The tanker came back and the trips ran late." if e["kind"] == "delay"
                                                                    else "The current plan still works, so nothing moves.")
            return
        with telemetry.span("replan", broken=len(bad)):
            made = replan.propose(w, bad, self.extra)
        if not bad and not made["changes"]:
            self.proposal, self.extra = None, set()
            for e in fresh:
                e["status"], e["outcome"] = "handled", "The current plan already covers it, so nothing moves."
            return
        if self.proposal is None:
            self._proposals += 1
        self.proposal = made | {
            "id": f"P-{self._proposals:02d}", "cause": self._cause or (fresh[-1]["title"] if fresh else "Plan no longer holds"),
            "state_version": w.version, "events": [e["id"] for e in fresh],
        }
        for e in fresh:
            e["affected"] = sorted(bad)
            firm = sum(t.approved for t in w.planned if t.id in bad)
            e["severity"] = "major" if firm or len(bad) > 3 or made["scope"] == "open" else "minor"

    def _apply_proposal(self) -> None:
        w, p = self.world, self.proposal
        firm = defaultdict(int)
        for t in p["lost"]:
            firm[t.village_id] += t.approved
        keep, out = p["keep"], p["plan"]
        w.use_plan(out, keep, p["cause"])
        w.plan_info["use"] = w.plan_info["use"] | {"wells": self._well_days()}
        for t in out.trips:
            if firm[t.village_id] > 0:
                firm[t.village_id] -= 1
                w.approve(t.id)
        self._record(out, p["cause"], "engineer", p["changes"], scope=p["scope"],
                     impact={"before": p["before"], "after": p["after"]})
        for e in self.events:
            if e["id"] in p["events"]:
                e["status"], e["outcome"] = "handled", f"Plan {w.plan_version} answers it."
        self._decided("approved", f"Plan {w.plan_version}: {p['cause']}", level="L3")
        self.proposal, self.extra = None, set()

    # recommendations

    def recommendations(self) -> list[dict]:
        w = self.world
        committed = self._forecasts()[0]
        rows = [
            *decisions.replanning(w, self.proposal),
            *decisions.dispatch(w, committed, self._biggest),
            *decisions.checks(w, self.events),
            *decisions.payments(w),
        ]
        if self.proposal:  # trips that are about to change are not offered one by one
            moving = {t.id for t in self.proposal["lost"]}
            rows = [r for r in rows if r["kind"] != "dispatch" or not moving & set(r["trip_ids"])]
        rows = [r | {"state_version": w.version, "status": "open"} for r in rows
                if self.rejected.get(r["id"]) != w.plan_version]
        return sorted(rows, key=lambda r: -r["score"])

    def recommend(self, rec_id: str, action: str, note: str = "") -> None:
        """The engineer's answer to one recommendation."""
        rec = next((r for r in self.recommendations() if r["id"] == rec_id), None)
        if rec is None:
            raise Stale("That recommendation has changed. Look at the list again.")
        if action not in ("approve", "reject"):
            raise ValueError("action must be approve or reject")
        w = self.world
        if action == "reject":
            self.rejected[rec_id] = w.plan_version
            if rec["kind"] == "replan":
                for e in self.events:
                    if e["id"] in self.proposal["events"]:
                        e["status"], e["outcome"] = "handled", "The engineer kept the current plan."
                self.proposal, self.extra = None, set()
            self._decided("rejected", rec["title"], note=note, level=rec["level"])
        elif rec["kind"] == "replan":
            self._apply_proposal()
        elif rec["kind"] == "dispatch":
            self.approve(rec["trip_ids"])
        elif rec["kind"] == "check":
            event = next(e for e in self.events if f"R-{e['id']}" == rec_id)
            reading = next(r for r in self.readings if r["id"] == event["reading"])
            v = w.villages[event["target"]]
            tank.observe(v, reading["level_l"], reading["sd_l"])
            reading["used"] = True
            event["status"], event["outcome"] = "handled", "The engineer accepted the reading."
            self._decided("approved", f"Reading at {v.name} accepted", note=note)
            self._rethink(v.id)
        else:
            raise ValueError("this one is settled by a call or on the bill itself")
        w.version += 1

    def _decided(self, action, what, note="", by="engineer", level="L3") -> None:
        self.log.append({"action": action, "what": what, "note": note, "by": by, "level": level,
                         "at_h": self.world.now_h})
        ledger.append(self.world.ledger, "decision", self.log[-1] | {})

    # calls and bills

    def _after_bill(self, village_id: str, before: float) -> None:
        v = self.world.villages.get(village_id)
        if v and abs(v.level_l - before) > 0.02 * v.capacity_l:
            self._rethink(v.id)

    def answer(self, bill_id: str, answer: dict) -> None:
        w = self.world
        bill = w._bill(bill_id)
        v = w.villages.get(bill.village_id)
        before = v.level_l if v else 0.0
        reply = Answer(**answer)
        expected = before + self._record_answer(bill, reply)
        if v and reply.fill in tank.FILL and reply.confidence >= 0.7:
            self._keep(v, "resident", tank.FILL[reply.fill], w.now_h, reply.confidence, expected / v.capacity_l, used=True,
                       method=f"Call about {bill_id}")
        self._after_bill(bill.village_id, before)

    def _record_answer(self, bill, reply) -> float:
        """Keep the answer. Returns the water it proved, which counts before the spoken level is compared."""
        counted = bill.id in self.world.credited
        self.world.record_answer(bill.id, reply)
        return 0.0 if counted else self.world.credited.get(bill.id, 0.0)

    def _calls(self) -> None:
        """SIMULATED replies for the loads this session sends. No real phone rings. Each bill gets the lab's own
        call model: 48 in 100 calls completed, up to three contacts, 11 in 100 answers wrong. One try every
        half hour from 07:00 to 21:00."""
        w = self.world
        if not CALL_FROM <= w.now_h % 24 <= CALL_TO:
            return
        if any(b.id not in w._verdicts for b in w.bills):
            w._settle()  # paper checks come before any call
        for bill in [b for b in w.bills if b.id not in self._opening_bills and w._another_call(b)]:
            tried = len(bill.answers) + bill.missed_calls
            luck = random.Random(f"{w.seed}:{bill.id}:reply:{tried}")
            if luck.random() >= COMPLETION:
                w.record_missed(bill.id)
                continue
            v = w.villages[bill.village_id]
            before = v.level_l
            fill = _fill(v.true_l / v.capacity_l)
            came = "no" if luck.random() < WRONG else "yes"  # every load this session sends does arrive
            before += self._record_answer(bill, Answer(came, fill, confidence=1.0, transcript="Simulated reply, no real call was made."))
            self._keep(v, "resident", tank.FILL[fill], w.now_h, 1.0, before / v.capacity_l, used=True,
                       method=f"Simulated call about {bill.id}", simulated=True)

    def missed(self, bill_id: str) -> None:
        self.world.record_missed(bill_id)

    def decide(self, bill_id: str, action: str, note: str = "") -> None:
        w = self.world
        bill = w._bill(bill_id)
        v = w.villages.get(bill.village_id)
        before = v.level_l if v else 0.0
        w.decide(bill_id, action, note)
        self._decided("approved" if action == "clear" else "rejected", f"Bill {bill_id} {action}ed" if action == "clear"
                      else f"Bill {bill_id} held", note=note)
        self._after_bill(bill.village_id, before)

    # time

    def tick(self, hours: int) -> None:
        w = self.world
        day = int(w.now_h // 24)
        open_before = sum(not t.approved for t in w.planned)
        w.tick(hours)
        gone = open_before - sum(not t.approved for t in w.planned)
        if self.proposal:
            self._ask = True
        self._settle_events()
        if not self.proposal and (gone or int(w.now_h // 24) != day):
            self._plan(f"{gone} open trip{'s' if gone != 1 else ''} passed without approval" if gone else "New day")

    def _blocked(self, trip) -> str:
        return replan.broken(self.world, self.closed_since).get(trip.id, "")

    def _shift(self) -> None:
        for trip, minutes in replan.shift_late(self.world):
            what = f"{trip.id} to {self.world.villages[trip.village_id].name} starts {minutes:.0f} minutes later"
            self._decided("shifted", what, note=f"{trip.tanker_id} is running late", by="console", level="L2")

    def _after_step(self) -> None:
        w = self.world
        self._shift()
        for t in w.planned:
            if t.approved and t.id not in self._finished and w._back(t) <= w.now_h:
                self._finished.add(t.id)
                self.done.append(outcomes.finish(w, t, w._back(t)))
        known = {i for e in self.events if e["status"] == "open" for i in e["affected"]}
        firm = {t.id for t in w.planned if t.approved}
        late = {k: why for k, why in replan.broken(w, self.closed_since).items() if k in firm and ("back only" in why or "could not start" in why) and k not in known}
        if late:
            trip = next(t for t in w.planned if t.id in late)
            self._cause = f"{trip.tanker_id} is too late for its next trip"
            self._event("delay", trip.id, self._cause, f"{len(late)} trip{'s' if len(late) > 1 else ''} can no longer start on time.", "minor",
                        by="tracker", affected=sorted(late))
            self._ask = True
        self._calls()

    # what the screens read

    def _forecasts(self) -> tuple[Forecast, Forecast]:
        w = self.world
        if self._cached is None or self._cached[0] != w.version:
            with telemetry.span("forecast", villages=len(w.villages)):
                villages = list(w.villages.values())
                coming = [t for t in w.planned if "arrive" not in w._progress.get(t.id, ())]
                firm = Forecast(villages, [t for t in coming if t.approved], w.now_h, w.tmax)
                self._cached = w.version, firm, Forecast(villages, coming, w.now_h, w.tmax)
        return self._cached[1], self._cached[2]

    def forecast(self, village_id: str) -> dict:
        w = self.world
        v = w.villages[village_id]
        firm, full = self._forecasts()
        return {
            "village_id": v.id, "name": v.name, "now_h": w.now_h, "capacity_l": v.capacity_l,
            "reserve_l": round(float(firm.reserve[firm.index[v.id]])),
            "approved": firm.summary(v.id) | firm.path(v.id), "planned": full.summary(v.id) | full.path(v.id),
            "demand": demand_parts(v, w.tmax(int(w.now_h // 24))),
            "learned": round(v.learned, 3), "learned_sd": round(v.learned_sd, 3), "surge": round(v.surge, 2),
            "readings": [r for r in self.readings if r["village_id"] == v.id][-8:],
            "arrivals": [{"trip_id": t.id, "arrive_h": round(t.arrive_h, 2), "litres": t.litres, "approved": t.approved}
                         for t in w.planned if t.village_id == v.id and "arrive" not in w._progress.get(t.id, ())],
        }

    def trip_status(self, t) -> str:
        done = self.world._progress.get(t.id, set())
        if not t.approved:
            return "proposed"
        if "bill" in done:
            return "back"
        if "arrive" in done:
            return "delivered"
        if "fill" in done:
            return "on the way" if t.depart_h <= self.world.now_h else "filling"
        return "approved"

    def proposal_view(self) -> dict | None:
        p = self.proposal
        if not p:
            return None
        return {
            "id": p["id"], "version": self.world.plan_version + 1, "cause": p["cause"], "scope": p["scope"],
            "changes": p["changes"], "kept": len(p["keep"]), "before": p["before"], "after": p["after"],
            "villages": p["villages"], "broken": [{"trip_id": k, "why": v} for k, v in p["bad"].items()],
            "short": p["plan"].short, "events": p["events"],
        }

    def view(self) -> dict:
        w = self.world
        firm, full = self._forecasts()
        last = {}
        for r in self.readings:
            last[r["village_id"]] = r
        villages = {}
        for v in w.villages.values():
            s = firm.summary(v.id)
            path = firm.path(v.id, STEP_H)
            villages[v.id] = s | {
                "risk": risk_score(s["low_share_24h"], v, self._biggest),
                "reserve_l": round(float(firm.reserve[firm.index[v.id]])),
                "use_l_day": round(self.use_l_day(v)),
                "learned": round(v.learned, 3), "surge": round(v.surge, 2),
                "p": path["p_low"], "p_plan": full.path(v.id, STEP_H)["p_low"],
                "last": {k: last[v.id][k] for k in ("source", "at_h", "sd_l")},
            }
        low = [[int(x) for x in (f.mean[:, ::STEP_H] < f.reserve[:, None]).sum(axis=0)] for f in (firm, full)]
        info = w.plan_info
        booked = self._well_days()
        return {
            "plan": {
                "version": w.plan_version, "objective": info.get("objective", {}), "wells": booked,
                "tanker_minutes": info.get("use", {}).get("tanker_minutes", 0),
                "tanker_minutes_open": info.get("use", {}).get("tanker_minutes_open", 0),
                "short": [s | {"village": w.villages[s["village_id"]].name} for s in info.get("short", ())],
                "history": self.plans[-12:],
            },
            "status": {t.id: self.trip_status(t) for t in w.planned},
            "recs": self.recommendations(), "policy": decisions.POLICY,
            "events": self.events[-40:], "proposal": self.proposal_view(),
            "villages": villages, "curve": {"step_h": STEP_H, "approved": low[0], "planned": low[1]},
            "unmet_72h_l": {"approved": round(float(firm.short_by[:, -1].sum())),
                            "planned": round(float(full.short_by[:, -1].sum()))},
            "readings": self.readings[-60:], "outcomes": outcomes.view(self),
            "down": {k: [list(x) for x in v if x[1] > w.now_h] for k, v in w.down.items()},
            "well_left": dict(w.well_cut), "lost": w.lost[-20:],
        }
