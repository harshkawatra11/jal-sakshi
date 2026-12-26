"""Which well fills which tanker for which village, and when.

A mixed-integer programme decides the number of loads; a greedy schedule then places each load in the
earliest slot with a free tanker, open roads, working hours and water left under the well's daily limit.
"""
from collections import defaultdict
from dataclasses import dataclass, field
from datetime import date, timedelta
from math import ceil, floor

import numpy as np
from scipy.optimize import Bounds, LinearConstraint, milp

from . import tank
from .roads import CLOSE_AT
from .types import PlannedTrip

DAY_START, DAY_END = 5.0, 20.0  # ASSUMPTION: working day
FILL_H = UNLOAD_H = 25 / 60  # ASSUMPTION
STEP_H = 0.5
HORIZON_H = 48
WINDY = "the windy hours in the model"
MARKED = "the storm warning you marked"


@dataclass
class Plan:
    trips: list[PlannedTrip] = field(default_factory=list)
    waiting: list[dict] = field(default_factory=list)
    unmet: dict[str, float] = field(default_factory=dict)


def allocate(needs, safe, minutes, litres, fleet_minutes, priority, unmet_cost=0.2, whole=True):
    """needs[v], priority[v]; safe[w]; minutes[w][v] round trip (inf when closed). Returns trips[w][v], unmet[v].

    whole=False solves the linear relaxation of the same programme, many times faster, and rounds a part load up
    when it is worth a trip (about 1,000 litres or more). The scheduler still enforces every limit."""
    W, V = len(safe), len(needs)
    n = W * V + V
    m = np.asarray(minutes, float)
    ok = np.isfinite(m)
    mins = np.where(ok, m, 0).ravel()
    c = np.concatenate([mins, unmet_cost * np.asarray(priority, float)])
    rows, lo, hi = [], [], []
    for v in range(V):  # demand met or recorded as unmet
        r = np.zeros(n)
        r[[w * V + v for w in range(W)]] = litres
        r[W * V + v] = 1
        rows.append(r)
        lo.append(needs[v])
        hi.append(np.inf)
    for w in range(W):  # never above the well's safe limit
        r = np.zeros(n)
        r[w * V : (w + 1) * V] = litres
        rows.append(r)
        lo.append(-np.inf)
        hi.append(safe[w])
    r = np.zeros(n)
    r[: W * V] = mins
    rows.append(r)
    lo.append(-np.inf)
    hi.append(fleet_minutes)
    ub = np.concatenate([np.where(ok, 50, 0).ravel(), np.full(V, np.inf)])
    res = milp(
        c,
        integrality=np.r_[np.full(W * V, int(whole)), np.zeros(V)],
        bounds=Bounds(0, ub),
        constraints=LinearConstraint(np.array(rows), lo, hi),
        options={"time_limit": 1.5, "mip_rel_gap": 0.01},
    )
    if res.x is None:
        raise RuntimeError("no plan: " + res.message)
    x = res.x[: W * V]
    x = (np.rint(x) if whole else np.floor(x + 0.8)).astype(int).reshape(W, V)
    return x, np.maximum(0, np.asarray(needs) - x.sum(0) * litres)


def clock(h: float) -> str:
    total = round((h % 24) * 60)
    return f"{total // 60:02d}:{total % 60:02d}"


def inr(x: float) -> str:
    """Indian digit grouping: 1,40,000."""
    s = str(round(x))
    head, tail = s[:-3], s[-3:]
    groups = []
    while head:
        groups.insert(0, head[-2:])
        head = head[:-2]
    return ",".join([*groups, tail])


def peak_risk(risk, start: float, end: float) -> float:
    return max(risk(h) for h in range(floor(start), max(ceil(end - 1e-9), floor(start) + 1)))


def _weather_clause(risk, warned, start: float, back: float) -> str:
    day = int(start // 24) * 24
    later = next((h for h in range(ceil(back - 1e-9), day + 24) if risk(h) >= CLOSE_AT), None)
    if later is not None:
        return f"returns before {MARKED if warned(later) else WINDY} from {clock(later)}"
    earlier = next((h for h in range(floor(start) - 1, day - 1, -1) if risk(h) >= CLOSE_AT), None)
    if earlier is not None:
        return f"leaves after {MARKED if warned(earlier) else WINDY} up to {clock(earlier + 1)}"
    return "meets no road-closing hours that day"


def _slot(now_h, free_from, drive_calm, well, litres, used, risk, warned, route):
    """First start time within the horizon that satisfies every limit, or what stood in the way."""
    start = ceil(max(now_h, free_from) / STEP_H - 1e-9) * STEP_H
    blocked = None
    while start < now_h + HORIZON_H:
        day, hour = int(start // 24), start % 24
        back = start + FILL_H + UNLOAD_H + 2 * drive_calm / 60
        if hour >= DAY_START and back - day * 24 <= DAY_END and used[well.id, day] + litres <= well.safe_l_day:
            peak = peak_risk(risk, start, back)
            if peak >= CLOSE_AT:
                if any(warned(h) for h in range(floor(start), ceil(back - 1e-9))):
                    blocked = MARKED
                else:
                    blocked = blocked or WINDY
            else:
                leg = route(min(round(peak, 1), CLOSE_AT - 0.01))
                if leg is not None:
                    back = start + FILL_H + UNLOAD_H + 2 * leg.minutes / 60
                    if back - day * 24 <= DAY_END and peak_risk(risk, start, back) < CLOSE_AT:
                        return start, back, leg, None
        start += STEP_H
    return None, None, None, blocked or "a free tanker or water under the well limit"


def make_plan(
    now_h,
    villages,
    wells,
    tankers,
    tmax,
    risk,
    route,
    day0: date | None = None,
    pending: dict | None = None,
    busy: dict | None = None,
    pumped: dict | None = None,
    first_id: int = 1,
    warned=None,
    whole: bool = True,
) -> Plan:
    """now_h counts hours from 00:00 of day 0. tmax(day) and risk(hour) give the forecast, warned(hour) says
    whether an engineer's warning covers it, and route(well_id, village_id, risk) gives a Route or None.
    pending is litres already on the way by village, busy is when each tanker is next free, pumped is litres
    already drawn or booked by (well_id, day)."""
    pending, busy = pending or {}, busy or {}
    warned = warned or (lambda h: False)
    used = defaultdict(float, pumped or {})
    out = Plan()
    if not villages or not tankers:
        return out
    litres = tankers[0].litres
    today = int(now_h // 24)
    heat = tmax(today)
    needs, priority = [], []
    for v in villages:
        target = min(v.capacity_l, 3 * tank.daily_use(v, heat))
        needs.append(max(0.0, target - v.level_l - pending.get(v.id, 0.0)))
        p = tank.p_dry(v, 48, heat)
        priority.append(3 if p > 0.5 else 2 if p > 0.2 else 1)
    calm = [[route(w.id, v.id) for v in villages] for w in wells]
    minutes = [[2 * r.minutes + 60 * (FILL_H + UNLOAD_H) if r else np.inf for r in row] for row in calm]
    fleet = len(tankers) * (DAY_END - DAY_START) * 60
    safe = [w.safe_l_day if w.power else 0.0 for w in wells]
    counts, unmet = allocate(needs, safe, minutes, litres, fleet, priority, whole=whole)
    out.unmet = {v.id: float(u) for v, u in zip(villages, unmet, strict=True) if u > 0}

    loads = []
    for j, v in enumerate(villages):
        nth = 0
        for i in range(len(wells)):
            for _ in range(counts[i][j]):
                # a village's second load is only as urgent as the day its first load runs out
                due = tank.hours_left(v, heat) + nth * 24 * litres / max(tank.daily_use(v, heat), 1.0)
                loads.append((due, j, nth, i))
                nth += 1
    free = {t.id: max(now_h, busy.get(t.id, now_h)) for t in tankers}
    number = first_id
    for _, j, nth, i in sorted(loads):
        v, w = villages[j], wells[i]
        t = min(tankers, key=lambda x: free[x.id])
        start, back, leg, cause = _slot(
            now_h,
            free[t.id],
            calm[i][j].minutes,
            w,
            litres,
            used,
            risk,
            warned,
            lambda r, w=w, v=v: route(w.id, v.id, r),
        )
        hours = tank.hours_left(v, heat)
        if start is None:
            out.waiting.append(
                {
                    "village_id": v.id,
                    "well_id": w.id,
                    "litres": litres,
                    "reason": f"{v.name} has {hours:.0f} hours of water. This load waits for {cause}.",
                }
            )
            continue
        day = int(start // 24)
        free[t.id] = back
        used[w.id, day] += litres
        depart = start + FILL_H
        on = "" if day == today else f" on {(day0 + timedelta(day)):%d %b}" if day0 else " the next day"
        reason = (
            f"{f'Load {nth + 1}. ' if nth else ''}{v.name} has {hours:.0f} hours of water. Leaving at {clock(depart)}{on} "
            f"{_weather_clause(risk, warned, start, back)}. "
            f"{w.name} stays {inr(w.safe_l_day - used[w.id, day])} litres under its limit."
        )
        out.trips.append(
            PlannedTrip(f"T-{number:02d}", w.id, v.id, t.id, depart, depart + leg.minutes / 60, litres, leg, reason)
        )
        number += 1
    return out
