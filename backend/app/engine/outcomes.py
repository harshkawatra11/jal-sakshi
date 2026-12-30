"""What happened against what was planned, and what the console learned from it."""
from . import tank
from .plan import DAY_END, DAY_START, FILL_H

ON_TIME_MIN = 15


def view(ops) -> dict:
    w = ops.world
    done = ops.done
    late = [d["late_min"] for d in done]
    errors = [r for r in ops.readings if r["error"] is not None]
    bills = w.bills
    status = [w._status(b) for b in bills]
    paper = [not any(c.result == "fail" for c in w._checks(b) if c.code in ("C1", "C2", "C3", "C4", "C6")) for b in bills]
    firm = {"yes", "no"}
    answered = [any(a.arrived in firm for a in b.answers) for b in bills]
    yes = [p and s == "cleared" for p, s in zip(paper, status, strict=True)]
    by_source = {}
    for r in errors:
        by_source.setdefault(r["source"], []).append(abs(r["error"]))
    use = {}
    for d in done:
        use[d["tanker_id"]] = use.get(d["tanker_id"], 0.0) + d["back_h"] - d["start_h"]
    opened = ops.opened_h
    shift = sum(
        max(0.0, min(d * 24 + DAY_END, w.now_h) - max(d * 24 + DAY_START, opened))
        for d in range(int(opened // 24), int(w.now_h // 24) + 1)
    )
    people = [r for r in ops.log if r["by"] == "engineer"]
    return {
        "funnel": [
            {"step": "Trips billed", "n": len(bills)},
            {"step": "Possible on paper and road", "n": sum(paper)},
            {"step": "Village answered", "n": sum(p and a for p, a in zip(paper, answered, strict=True))},
            {"step": "Cleared for payment", "n": sum(yes)},
        ],
        "checks": {b.id: {c.code: c.result for c in w._checks(b)} for b in bills},
        "status": {k: status.count(k) for k in ("cleared", "waiting", "held")},
        "rupees": {k: sum(b.rupees for b, s in zip(bills, status, strict=True) if s == k)
                   for k in ("cleared", "waiting", "held")},
        "trips": {
            "done": len(done), "lost": len(w.lost),
            "on_time": sum(x <= ON_TIME_MIN for x in late),
            "mean_late_min": round(sum(late) / len(late), 1) if late else None,
            "rows": done[-60:],
        },
        "errors": {
            "rows": [{k: r[k] for k in ("village_id", "at_h", "source", "error", "simulated")} for r in errors[-60:]],
            "mean_abs": round(sum(abs(r["error"]) for r in errors) / len(errors), 3) if errors else None,
            "by_source": {k: {"n": len(x), "mean_abs": round(sum(x) / len(x), 3)} for k, x in by_source.items()},
        },
        "tankers": [
            {"id": k, "hours": round(use.get(k, 0.0), 1), "open_h": round(shift, 1),
             "trips": sum(d["tanker_id"] == k for d in done)}
            for k in w.tankers
        ],
        "learned": sorted(
            ({"village_id": v.id, "factor": round(v.learned, 3)} for v in w.villages.values() if abs(v.learned - 1) > 0.002),
            key=lambda r: -abs(r["factor"] - 1),
        ),
        "decisions": {
            "approved": sum(r["action"] == "approved" for r in people),
            "rejected": sum(r["action"] == "rejected" for r in people),
            "overrides": sum(1 for b in bills if b.id in w.decisions),
            "automatic": sum(r["by"] == "console" for r in ops.log),
            "log": ops.log[-60:],
        },
    }


def finish(world, trip, back: float) -> dict:
    """The record of a finished trip."""
    start = trip.depart_h - FILL_H
    first = trip.first_depart_h if trip.first_depart_h is not None else trip.depart_h
    return {
        "id": trip.id, "tanker_id": trip.tanker_id, "village_id": trip.village_id, "well_id": trip.well_id,
        "planned_h": round(first, 2), "depart_h": round(trip.depart_h, 2), "arrive_h": round(trip.arrive_h, 2),
        "start_h": round(start, 2), "back_h": round(back, 2), "litres": trip.litres, "late_min": round(trip.late_min),
        "level_share": round(world.villages[trip.village_id].level_l / world.villages[trip.village_id].capacity_l, 2),
        "use_l_day": round(tank.daily_use(world.villages[trip.village_id], world.tmax(int(back // 24)))),
    }
