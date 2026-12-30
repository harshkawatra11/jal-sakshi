"""What the console recommends, each with the facts an engineer needs to say yes or no.

Autonomy. L1: the console suggests and the engineer acts. L2: the console acts alone, only for the same load from
the same well, moved by an hour at most (replan.shift_late). L3: the engineer must decide. Priorities, a bill in
doubt and any change of well, tanker or village are always L3. A bill that passes the checks and is confirmed by a
resident clears by rule (world._status).
"""
from . import tank
from .forecast import Forecast, risk_score
from .plan import DAY_END, DAY_START, FILL_H, clock, inr
from .replan import AUTO_SHIFT_MIN

SOON_H = 36


def _day(world, day: int) -> str:
    ahead = day - int(world.now_h // 24)
    return "today" if ahead == 0 else "tomorrow" if ahead == 1 else f"in {ahead} days"


def _when(world, hour: float) -> str:
    return f"{_day(world, int(hour // 24))} at {clock(hour)}"


def _constraints(world, trips) -> list[dict]:
    rows = []
    for well_id, day in sorted({(t.well_id, int((t.depart_h - FILL_H) // 24)) for t in trips}, key=lambda x: x[::-1]):
        booked = world.meter.get((well_id, day), 0.0) + sum(
            t.litres for t in world.planned
            if t.well_id == well_id and int((t.depart_h - FILL_H) // 24) == day
            and "fill" not in world._progress.get(t.id, ()) and world._back(t) > world.now_h
        )
        limit = world.safe_l(well_id)
        rows.append({"name": "Well limit", "ok": booked <= limit,
                     "detail": f"{world.well_name(well_id)}: {inr(booked)} of {inr(limit)} litres booked {_day(world, day)}"})
        if len(rows) == 2:
            break
    last = max(world._back(t) for t in trips)
    first = min(t.depart_h - FILL_H for t in trips)
    rows.append({"name": "Shift", "ok": last % 24 <= DAY_END and first % 24 >= DAY_START,
                 "detail": f"all back by {clock(max(world._back(t) % 24 for t in trips))}, shift ends {clock(DAY_END)}"})
    peak = max(world._plan_risk(h) for t in trips for h in range(int(t.depart_h - FILL_H), int(world._back(t)) + 1))
    rows.append({"name": "Road and wind", "ok": peak < 0.6,
                 "detail": f"highest storm level on these trips {peak:.2f}, roads close at 0.60"})
    return rows


def _alternatives(world, village, trips) -> list[dict]:
    first = trips[0]
    day = int((first.depart_h - FILL_H) // 24)
    rows = []
    for w in world.wells.values():
        if w.id == first.well_id:
            continue
        route = world.open_route(w.id, village.id)
        if route is None:
            rows.append({"option": f"From {w.name}", "effect": "no open road"})
            continue
        room = world.safe_l(w.id) - world.meter.get((w.id, day), 0.0)
        extra = route.minutes - first.route.minutes
        way = f"{abs(extra):.0f} min {'longer' if extra >= 0 else 'shorter'} each way"
        rows.append({"option": f"From {w.name}", "effect": way if room > first.litres else f"{way}, no water left that day"})
    heat = world.tmax(int(world.now_h // 24))
    wait = tank.p_dry(village, 24, heat)
    rows.append({"option": "Wait a day", "effect": f"chance of a dry tank by then {max(1, round(100 * wait))}%"})
    return rows


def _uncertainty(world, village) -> str:
    share = 100 * village.level_sd / village.capacity_l
    return f"Level known to about {share:.0f}% of the tank ({inr(village.level_sd)} litres either way)."


def dispatch(world, committed: Forecast, biggest: int) -> list[dict]:
    """One recommendation for each village with proposed trips leaving soon."""
    by_village: dict[str, list] = {}
    for t in sorted(world.planned, key=lambda t: t.depart_h):
        if not t.approved and world.now_h <= t.depart_h - FILL_H <= world.now_h + SOON_H:
            by_village.setdefault(t.village_id, []).append(t)
    if not by_village:
        return []
    firm = [t for t in world.planned if t.approved and t.village_id in by_village and world._back(t) > world.now_h
            and "arrive" not in world._progress.get(t.id, ())]
    offered = [t for trips in by_village.values() for t in trips]
    # One run for all of them: a village's forecast depends only on its own trips.
    then = Forecast([world.villages[vid] for vid in by_village], firm + offered, world.now_h, world.tmax)
    rows = []
    for vid, trips in by_village.items():
        v = world.villages[vid]
        after = then.summary(vid)
        before = committed.summary(vid)
        first = trips[0]
        score = risk_score(before["low_share_24h"], v, biggest)
        hours = tank.hours_left(v, world.tmax(int(world.now_h // 24)))
        litres = sum(t.litres for t in trips)
        many = f"{len(trips)} loads" if len(trips) > 1 else "one load"
        rows.append({
            "id": f"R-{vid}", "kind": "dispatch", "level": "L1", "village_id": vid,
            "title": f"Send {many} to {v.name}",
            "trigger": f"{hours:.0f} hours of water left, chance of falling below reserve within a day "
                       f"{100 * before['p_reserve_24h']:.0f}%",
            "action": f"{first.tanker_id} fills at {world.well_name(first.well_id)} {_when(world, first.depart_h - FILL_H)}"
                      + (f", then {len(trips) - 1} more" if len(trips) > 1 else ""),
            "trip_ids": [t.id for t in trips], "litres": litres,
            "impact": {
                "label": "Risk within 48 hours", "before": before["p_dry_48h"], "after": after["p_dry_48h"],
                "safe_before_h": before["safe_from_h"], "safe_after_h": after["safe_from_h"],
                "unmet_before_l": before["unmet_72h_l"], "unmet_after_l": after["unmet_72h_l"],
            },
            "constraints": _constraints(world, trips),
            "uncertainty": _uncertainty(world, v),
            "alternatives": _alternatives(world, v, trips),
            "owner": "Tanker desk", "score": score, "by_h": first.depart_h - FILL_H,
        })
    return rows


def payments(world) -> list[dict]:
    """Bills an answer or a decision would settle. A doubtful bill is always the engineer's."""
    rows = []
    for b in world.bills:
        if b.id in world.decisions:
            continue
        status, why = world._status(b), world._verdicts[b.id][1]
        name = world.village(b.village_id).name
        ask = world._another_call(b)
        if status == "cleared" or (status == "held" and not ask and b.answers):
            continue
        v = world.villages.get(b.village_id)
        call = status == "waiting" and ask
        rows.append({
            "id": f"R-{b.id}", "kind": "ask" if call else "payment", "level": "L1" if call else "L3",
            "village_id": b.village_id, "bill_id": b.id,
            "title": f"Ask {name} if load {b.id} came" if call else f"Decide bill {b.id} for {name}",
            "trigger": why,
            "action": "Ring a resident: did it come, how full, is it clean" if call
                      else f"Clear or hold {'₹' + inr(b.rupees)}, with a note",
            "trip_ids": [], "litres": b.litres,
            "impact": {"label": "Water that counts in the forecast", "before": None, "after": None,
                       "litres": b.litres, "rupees": b.rupees},
            "constraints": [
                {"name": c.label, "ok": c.result != "fail", "detail": c.detail}
                for c in world._checks(b) if c.result == "fail"
            ][:3] or [{"name": "Paper and road checks", "ok": True, "detail": "nothing on paper stands against it"}],
            "uncertainty": _uncertainty(world, v) if v else "This village is not in the district plan.",
            "alternatives": [{"option": "Engineer visits", "effect": "settles it, takes a field trip"},
                             {"option": "Leave it open", "effect": "the load stays out of the forecast"}],
            "owner": "Village desk" if call else "Payments engineer",
            "score": (30 if call else 12) + (25 if b.id == world.hero_bill_id else 0), "by_h": None,
        })
    return rows


def replanning(world, proposal: dict | None) -> list[dict]:
    if not proposal:
        return []
    out, changes = proposal["plan"], proposal["changes"]
    n = len(changes)
    kept = len(proposal["keep"])
    return [{
        "id": proposal["id"], "kind": "replan", "level": "L3", "village_id": None,
        "title": f"Approve plan {world.plan_version + 1}: {n} trip{'s' if n != 1 else ''} change, {kept} stay",
        "trigger": proposal["cause"],
        "action": f"{len(out.trips)} trips replace {len(proposal['lost'])}; "
                  + ("only affected trips move" if proposal["scope"] == "affected"
                     else "open trips of other villages move too"),
        "trip_ids": [t.id for t in out.trips], "litres": sum(t.litres for t in out.trips),
        "impact": {"label": "Unmet water in 72 hours", "before": None, "after": None,
                   "unmet_before_l": proposal["before"]["unmet_72h_l"], "unmet_after_l": proposal["after"]["unmet_72h_l"],
                   "below_before": proposal["before"]["below_72h"], "below_after": proposal["after"]["below_72h"]},
        "constraints": _constraints(world, out.trips) if out.trips else [],
        "uncertainty": "Tanker times are plans. Late starts under an hour are shifted without asking.",
        "alternatives": [
            {"option": "Keep the current plan", "effect": f"{len(proposal['bad'])} trips cannot run"},
            {"option": "Plan everything again", "effect": "more trips move than need to"},
        ],
        "owner": "District engineer", "score": 100.0, "by_h": min((t.depart_h - FILL_H for t in out.trips), default=None),
    }]


def checks(world, events: list[dict]) -> list[dict]:
    """A reading that does not fit the estimate asks for a second one."""
    rows = []
    for e in events:
        if e["kind"] != "conflict" or e["status"] != "open":
            continue
        v = world.villages[e["target"]]
        rows.append({
            "id": f"R-{e['id']}", "kind": "check", "level": "L1", "village_id": v.id,
            "title": f"Check the level at {v.name} again", "trigger": e["detail"],
            "action": "Take a second reading before water is moved on this one",
            "trip_ids": [], "litres": 0,
            "impact": {"label": "Doubt about the level", "before": None, "after": None},
            "constraints": [{"name": "Plan", "ok": True, "detail": "no trip moves until a second reading agrees"}],
            "uncertainty": _uncertainty(world, v),
            "alternatives": [{"option": "Trust the new reading", "effect": "the plan follows it at once"}],
            "owner": "Village desk", "score": 60.0, "by_h": None,
        })
    return rows


POLICY = [
    {"level": "L1", "name": "Recommend", "rule": "The console suggests, the engineer acts",
     "covers": "Trips from an approved well, calls, second readings"},
    {"level": "L2", "name": "Act and tell", "rule": f"Same load, same well, moved {AUTO_SHIFT_MIN} minutes or less",
     "covers": "Later start after a late return"},
    {"level": "L3", "name": "Engineer decides", "rule": "Nothing changes until a person approves",
     "covers": "Bills in doubt, priorities, change of well, tanker or village"},
]
