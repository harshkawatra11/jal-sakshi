"""Something changed: which trips no longer work, and the smallest change that puts them right.

Trips that still work are left alone. Only when moving the broken ones is not enough are the open, not yet
approved trips of other villages planned again as well.
"""
from collections import defaultdict

from .forecast import Forecast
from .plan import DAY_END, FILL_H, MARKED, clock, inr
from .roads import CLOSE_AT

WORTH_L = 5000  # one load: a smaller gap is no reason to move other villages' trips
AUTO_SHIFT_MIN = 60  # the most the console may move a trip by itself


def started(world, trip) -> bool:
    return "fill" in world._progress.get(trip.id, ())


def active(world) -> list:
    return [t for t in world.planned if world._back(t) > world.now_h]


def broken(world, closed_since: dict) -> dict[str, str]:
    """Trip id -> why it cannot run as planned. Trips already under way are not listed."""
    out = {}
    drawn = defaultdict(float, {k: v for k, v in world.meter.items()})
    free_at: dict[str, float] = {}
    trips = sorted(active(world), key=lambda t: (t.depart_h, t.id))
    for t in trips:
        start, back = t.depart_h - FILL_H, world._back(t)
        if started(world, t):
            free_at[t.tanker_id] = max(free_at.get(t.tanker_id, 0.0), back)
            continue
        key = t.well_id, int(start // 24)
        limit = world.safe_l(t.well_id)
        if start < world.now_h - 0.6:
            out[t.id] = f"it could not start at {clock(start)}"
        elif any(start < b and back > a for a, b in world.down.get(t.tanker_id, ())):
            out[t.id] = f"{t.tanker_id} is off the road"
        elif drawn[key] + t.litres > limit:
            out[t.id] = f"{world.well_name(t.well_id)} can give only {inr(limit)} litres a day"
        elif closed_since and t.version <= max(
            (closed_since.get(p, 0) for p in world.geo.pieces(t.well_id, t.village_id)), default=0
        ):
            out[t.id] = f"the road from {world.well_name(t.well_id)} is closed"
        elif world._in_warning(t):
            out[t.id] = f"it runs into {MARKED}"
        elif start < free_at.get(t.tanker_id, 0.0) - 1e-6:
            out[t.id] = f"{t.tanker_id} is back only at {clock(free_at[t.tanker_id])}"
        if t.id not in out:
            drawn[key] += t.litres
            free_at[t.tanker_id] = max(free_at.get(t.tanker_id, 0.0), back)
    return out


def shift_late(world) -> list[tuple]:
    """Level 2 autonomy. When a tanker is running late, move its next trips by the delay, as long as each keeps
    its load, its well, its day and its shift, and has moved by an hour at most. Returns (trip, minutes)."""
    moved, free_at = [], {}
    for t in sorted(active(world), key=lambda t: (t.depart_h, t.id)):
        start = t.depart_h - FILL_H
        ready = free_at.get(t.tanker_id, 0.0)
        if not started(world, t) and start < ready - 1e-6:
            minutes = 5 * -(-(ready - start) * 60 // 5)
            back = world._back(t) + minutes / 60
            day = int(start // 24)
            clear = all(world._plan_risk(h) < CLOSE_AT for h in range(int(start), int(back) + 1))
            if t.approved and t.late_min + minutes <= AUTO_SHIFT_MIN and back <= day * 24 + DAY_END and clear:
                t.late_min += minutes
                t.depart_h += minutes / 60
                t.arrive_h += minutes / 60
                moved.append((t, minutes))
        free_at[t.tanker_id] = max(ready, world._back(t))
    return moved


def propose(world, bad: dict[str, str], extra: set[str]) -> dict:
    """The revised plan for the broken trips and for villages in extra. Nothing is applied."""
    trips = active(world)
    keep = [t for t in trips if t.id not in bad]
    lost = [t for t in trips if t.id in bad]
    need = {t.village_id for t in lost} | extra
    order = [v for v in world.villages if v in need]
    out = world.plan_for(villages=order, keep=keep)
    scope = "affected"
    missing = sum(s["litres"] for s in out.short)
    if missing > WORTH_L:
        firm = [t for t in keep if t.approved]
        wide = world.plan_for(keep=firm)
        if sum(s["litres"] for s in wide.short) < missing / 2:
            lost += [t for t in keep if not t.approved]
            out, keep, scope = wide, firm, "open"
    changes = diff(world, lost, out.trips, bad)
    villages = list(world.villages.values())
    before = Forecast(villages, [t for t in trips if t.id not in bad], world.now_h, world.tmax)
    after = Forecast(villages, keep + out.trips, world.now_h, world.tmax)
    return {
        "plan": out, "keep": keep, "lost": lost, "scope": scope, "changes": changes,
        "before": _sum(before), "after": _sum(after), "bad": bad,
        "villages": [
            {"id": v, "name": world.villages[v].name, "before": before.summary(v), "after": after.summary(v)}
            for v in order
        ],
    }


def _sum(f: Forecast) -> dict:
    return {"below_72h": f.below(), "unmet_72h_l": round(float(f.short_by[:, -1].sum()))}


def diff(world, old: list, new: list, bad: dict[str, str]) -> list[dict]:
    """Trip by trip: moved, reassigned, dropped or added. Loads are paired within a village in time order."""
    rows = []
    by_village = defaultdict(lambda: ([], []))
    for t in sorted(old, key=lambda t: t.depart_h):
        by_village[t.village_id][0].append(t)
    for t in sorted(new, key=lambda t: t.depart_h):
        by_village[t.village_id][1].append(t)
    for vid, (was, now) in by_village.items():
        for i in range(max(len(was), len(now))):
            a, b = (was[i] if i < len(was) else None), (now[i] if i < len(now) else None)
            same = a and b and (a.well_id, a.tanker_id, round(a.depart_h, 2)) == (
                b.well_id, b.tanker_id, round(b.depart_h, 2))
            if same:
                continue
            if a and b:
                kind = "moved" if (a.well_id, a.tanker_id) == (b.well_id, b.tanker_id) else "reassigned"
            else:
                kind = "dropped" if a else "added"
            rows.append({
                "kind": kind, "village_id": vid, "village": world.villages[vid].name,
                "before": a and _leg(world, a), "after": b and _leg(world, b),
                "why": bad.get(a.id, "") if a else "",
                "approved": bool(a and a.approved),
            })
    order = {"reassigned": 0, "moved": 1, "added": 2, "dropped": 3}
    return sorted(rows, key=lambda r: (not r["approved"], order[r["kind"]], (r["after"] or r["before"])["depart_h"]))


def _leg(world, t) -> dict:
    return {"trip_id": t.id, "tanker_id": t.tanker_id, "well_id": t.well_id, "well": world.well_name(t.well_id),
            "depart_h": round(t.depart_h, 2), "arrive_h": round(t.arrive_h, 2), "litres": t.litres}
