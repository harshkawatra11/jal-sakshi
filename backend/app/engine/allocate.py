"""Three days of tanker work, decided in strict order: drinking reserve, then risk, then cost.

A linear programme picks how many loads go from each well to each village on each day. It is solved three
times: first to keep every village above its reserve, then, without giving any of that back, to top up the
villages most likely to run short, then, without giving either back, to spend the fewest tanker minutes.
The answer is rounded to whole loads, and a scheduler gives each load a tanker and a start time inside shifts,
filling points, open roads, daily well limits and vehicle downtime. A last pass adds a load wherever rounding left
a village below its reserve and a slot is free. Any litre still missing carries the reason.

whole=True solves the exact whole-number programme instead. It is slower, and over 14 simulated days it keeps
fewer villages wet, because it never sends a part load (data/eval.json, exact_allocator).
"""
from collections import defaultdict
from dataclasses import dataclass, field
from datetime import date, timedelta
from math import ceil, floor, hypot

import numpy as np
from scipy.optimize import Bounds, LinearConstraint, milp
from scipy.sparse import coo_matrix

from . import tank
from .plan import DAY_END, DAY_START, FILL_H, MARKED, STEP_H, UNLOAD_H, WINDY, Plan, _weather_clause, clock, inr
from .roads import CLOSE_AT
from .types import PlannedTrip

DAYS = 3
CAUTION = 1.0  # standard deviations: plan for the low end of what the tank may hold
RESERVE_H = 24.0  # ASSUMPTION: a village should never hold less than a day of water
FILL_POINTS = 2  # ASSUMPTION: tankers that can fill at one well at the same time
NODES, GAP = 60, 0.02  # work allowed when whole=True
NIGHT_H = 16.0  # from the end of one working day until about noon of the next, when water can come again
MENDS = 3  # passes that add loads for villages still below reserve
PACKING = 0.88  # part of the free time a schedule of whole trips can really fill
REASONS = {
    "well": "the wells are at their safe daily limit",
    "fleet": "no tanker hours are left in the working day",
    "road": "no open road reaches the village",
    "time": "no start time fits the shift, the filling points and the open roads",
}


@dataclass
class Allocation(Plan):
    """A Plan that also says what it achieved, what it used and why any litre was left out."""

    objective: dict = field(default_factory=dict)
    use: dict = field(default_factory=dict)
    short: list[dict] = field(default_factory=list)  # litres below reserve that this plan cannot deliver


def reserve_l(v, tmax_c: float) -> float:
    return min(0.8 * v.capacity_l, tank.daily_use(v, tmax_c) * RESERVE_H / 24)


def _solve(cost, rows, lo, hi, ub, whole, fallback=None):
    """The search stops after a fixed amount of work, not of time, so the same state gives the same plan on any
    computer. An earlier stage's answer still obeys every limit, so it stands in when a later stage finds none."""
    r, c, x = (np.concatenate([np.asarray(p[i]) for p in rows]) for i in range(3))
    a = coo_matrix((x, (r.astype(int), c.astype(int))), shape=(len(lo), len(cost))).tocsr()
    out = milp(cost, integrality=whole, bounds=Bounds(0, ub), constraints=LinearConstraint(a, lo, hi),
               options={"node_limit": NODES, "mip_rel_gap": GAP, "time_limit": 20.0})
    if out.x is not None:
        return out.x
    if fallback is None:
        raise RuntimeError("no plan: " + out.message)
    return fallback


def loads(level, doubt, use, reserve, capacity, weight, ends, safe, minutes, open_min, sizes, whole=True):
    """How many loads x[w][v][d][k]. level, use (litres an hour), reserve, capacity and weight are by village;
    ends[d] is hours from now to the end of day d; safe[w][d] litres; minutes[w][v] round trip, inf when closed;
    open_min[d][k] tanker minutes left by size. doubt[v][d] is litres held back because the estimate may be too high. Returns loads and the two protected objectives."""
    W, V, D, K = len(safe), len(level), len(ends), len(sizes)
    n = W * V * D * K
    S, U = n, n + V * D  # shortfall below reserve, then below a full tank
    total = n + 2 * V * D
    level, use, reserve, capacity = (np.asarray(a, float) for a in (level, use, reserve, capacity))
    m = np.asarray(minutes, float)
    ok = np.isfinite(m)

    def at(w, v, d, k):
        return ((w * V + v) * D + d) * K + k

    rows, lo, hi = [], [], []

    def add(cols, vals, low, high):
        rows.append((np.full(len(cols), len(lo)), cols, vals))
        lo.append(low)
        hi.append(high)

    for v in range(V):
        for d in range(D):
            cols = [at(w, v, e, k) for w in range(W) for e in range(d + 1) for k in range(K)]
            litres = [float(sizes[k]) for w in range(W) for e in range(d + 1) for k in range(K)]
            left = level[v] - use[v] * ends[d]
            floor_l = min(reserve[v] + doubt[v][d] + use[v] * NIGHT_H, capacity[v])
            add([*cols, S + v * D + d], [*litres, 1.0], floor_l - left, np.inf)
            add([*cols, U + v * D + d], [*litres, 1.0], capacity[v] - left, np.inf)
            before = use[v] * max(0.0, ends[d] - (DAY_END - DAY_START) / 2)
            add(cols, litres, -np.inf, max(0.0, capacity[v] - level[v] + before))
    for w in range(W):
        for d in range(D):
            cols = [at(w, v, d, k) for v in range(V) for k in range(K)]
            add(cols, [float(sizes[k]) for v in range(V) for k in range(K)], -np.inf, safe[w][d])
    for d in range(D):
        for k in range(K):
            cells = [(w, v) for w in range(W) for v in range(V) if ok[w][v]]
            add([at(w, v, d, k) for w, v in cells] or [0], [m[w][v] for w, v in cells] or [0.0],
                -np.inf, open_min[d][k])
    ub = np.full(total, np.inf)
    for w in range(W):
        for v in range(V):
            ub[at(w, v, 0, 0) : at(w, v, 0, 0) + D * K] = 12 if ok[w][v] else 0
    kind = np.r_[np.full(n, int(whole)), np.zeros(2 * V * D)]

    per_h = np.maximum(use, 1.0)
    first, second, third = np.zeros(total), np.zeros(total), np.zeros(total)
    for v in range(V):
        first[S + v * D : S + v * D + D] = 1 / per_h[v]  # hours short, so a small village counts as much as a large one
        second[U + v * D : U + v * D + D] = weight[v] / per_h[v]
    for w in range(W):
        for v in range(V):
            if ok[w][v]:
                third[at(w, v, 0, 0) : at(w, v, 0, 0) + D * K] = m[w][v]
    one = _solve(first, rows, lo, hi, ub, kind)
    cols = np.flatnonzero(first)
    add(cols, first[cols], -np.inf, float(first @ one) + 1e-3)
    two = _solve(second, rows, lo, hi, ub, kind, one)
    cols = np.flatnonzero(second)
    add(cols, second[cols], -np.inf, float(second @ two) * 1.01 + 1e-3)
    three = _solve(third, rows, lo, hi, ub, kind, two)
    x = three[:n]
    x = (np.rint(x) if whole else np.floor(x + 0.8)).astype(int).reshape(W, V, D, K)
    return x, {"hours_below_reserve": round(float(first @ three), 1),
               "weighted_hours_to_full": round(float(second @ three), 1),
               "tanker_minutes": round(float(third @ three))}


class Slots:
    """Who is free when: tankers, filling points, shifts, well limits and closed hours."""

    def __init__(self, now_h, tankers, wells, risk, warned, used, busy, fills, down):
        self.now, self.tankers, self.risk, self.warned = now_h, tankers, risk, warned
        self.limit = {w.id: w.safe_l_day if w.power else 0.0 for w in wells}
        self.used = used
        self.busy = {t.id: list(busy.get(t.id, ())) + list(down.get(t.id, ())) for t in tankers}
        self.fills = {w.id: list(fills.get(w.id, ())) for w in wells}
        self.end = (int(now_h // 24) + DAYS + (now_h % 24 > 12)) * 24
        self.level = {}

    def peak(self, a, b):
        out = 0.0
        for h in range(floor(a), max(ceil(b - 1e-9), floor(a) + 1)):
            if h not in self.level:
                self.level[h] = self.risk(h)
            out = max(out, self.level[h])
        return out

    def find(self, well, litres, calm_min, route, not_before=0.0):
        """The first start that fits: (tanker, start, back, route), or None and what stood in the way."""
        start = ceil(max(self.now, not_before) / STEP_H - 1e-9) * STEP_H
        size = [t for t in self.tankers if t.litres == litres]
        blocked = None
        while start < self.end:
            day = int(start // 24)
            back = start + FILL_H + UNLOAD_H + 2 * calm_min / 60
            if start - day * 24 < DAY_START:
                start = day * 24 + DAY_START
                continue
            if back - day * 24 > DAY_END or self.used[well, day] + litres > self.limit[well]:
                start = (day + 1) * 24 + DAY_START
                continue
            if sum(a < start + FILL_H and start < b for a, b in self.fills[well]) < FILL_POINTS:
                peak = self.peak(start, back)
                if peak >= CLOSE_AT:
                    marked = any(self.warned(h) for h in range(floor(start), ceil(back - 1e-9)))
                    blocked = MARKED if marked else blocked or WINDY
                else:
                    leg = route(min(round(peak, 1), CLOSE_AT - 0.01))
                    if leg is not None:
                        back = start + FILL_H + UNLOAD_H + 2 * leg.minutes / 60
                        if back - day * 24 <= DAY_END and self.peak(start, back) < CLOSE_AT:
                            for t in size:
                                if all(back <= a or start >= b for a, b in self.busy[t.id]):
                                    return (t, start, back, leg), None
            start += STEP_H
        return None, blocked

    def take(self, well, litres, tanker, start, back):
        self.used[well, int(start // 24)] += litres
        self.busy[tanker].append((start, back))
        self.fills[well].append((start, start + FILL_H))


def make_plan(
    now_h, villages, wells, tankers, tmax, risk, route, day0: date | None = None, pending=None, busy=None,
    pumped=None, fills=None, down=None, first_id: int = 1, warned=None, whole: bool = False, version: int = 1,
) -> Allocation:
    """As plan.make_plan, over three days. busy and down hold (from, to) hours by tanker, fills holds
    (from, to) hours by well."""
    warned = warned or (lambda h: False)
    pending, busy, fills, down = pending or {}, busy or {}, fills or {}, down or {}
    used = defaultdict(float, pumped or {})
    out = Allocation()
    if not villages or not tankers:
        return out
    today = int(now_h // 24)
    heat = tmax(today)
    # after midday a fourth working day is planned too, so the plan always covers the 72 hours people see
    days = [today + d for d in range(DAYS + (now_h % 24 > 12))]
    ends = [(d * 24 + DAY_END) - now_h if d * 24 + DAY_END > now_h else 0.0 for d in days]
    sizes = sorted({t.litres for t in tankers})
    slots = Slots(now_h, tankers, wells, risk, warned, used, busy, fills, down)
    calm = [[route(w.id, v.id) for v in villages] for w in wells]
    minutes = [[2 * r.minutes + 60 * (FILL_H + UNLOAD_H) if r else np.inf for r in row] for row in calm]
    open_min = [[0.0] * len(sizes) for _ in days]
    for d, day in enumerate(days):
        half = [day * 24 + DAY_START + i * STEP_H for i in range(round((DAY_END - DAY_START) / STEP_H))]
        half = [h for h in half if h >= now_h and slots.peak(h, h + STEP_H) < CLOSE_AT]
        for t in tankers:
            free = sum(all(h + STEP_H <= a or h >= b for a, b in slots.busy[t.id]) for h in half)
            open_min[d][sizes.index(t.litres)] += free * STEP_H * 60 * PACKING
    safe = [[max(0.0, slots.limit[w.id] - used[w.id, day]) for day in days] for w in wells]
    level = [v.level_l + pending.get(v.id, 0.0) for v in villages]
    use = [tank.daily_use(v, heat) / 24 for v in villages]
    weight = [0.1 + tank.p_dry(v, 48, heat) for v in villages]
    reserve = [reserve_l(v, heat) for v in villages]
    doubt = [[CAUTION * hypot(v.level_sd, tank.DEMAND_ERR * use[j] * h) for h in ends] for j, v in enumerate(villages)]
    given = (level, doubt, use, reserve, [v.capacity_l for v in villages], weight, ends, safe, minutes, open_min, sizes)
    try:
        count, out.objective = loads(*given, whole=whole)
    except RuntimeError:  # no whole-number answer within the work allowed: round the relaxed one
        count, out.objective = loads(*given, whole=False)

    jobs = []
    for j, v in enumerate(villages):
        nth = 0
        for d in range(len(days)):
            for i in range(len(wells)):
                for k, litres in enumerate(sizes):
                    for _ in range(count[i][j][d][k]):
                        hours = 24 * (level[j] + nth * litres) / max(use[j] * 24, 1.0)
                        jobs.append((d, hours, j, nth, i, litres))
                        nth += 1
    number, late = first_id, defaultdict(list)
    for d, _, j, nth, i, litres in sorted(jobs):
        v, w = villages[j], wells[i]
        found, blocked = slots.find(w.id, litres, calm[i][j].minutes, lambda r, w=w, v=v: route(w.id, v.id, r),
                                    not_before=days[d] * 24 if d else now_h)
        hours = tank.hours_left(v, heat)
        if found is None:
            late[v.id].append(blocked)
            out.waiting.append({
                "village_id": v.id, "well_id": w.id, "litres": litres,
                "reason": f"{v.name} has {hours:.0f} hours of water. This load waits for "
                          f"{blocked or 'a free tanker or water under the well limit'}.",
            })
            continue
        t, start, back, leg = found
        slots.take(w.id, litres, t.id, start, back)
        day, depart = int(start // 24), start + FILL_H
        on = "" if day == today else f" on {(day0 + timedelta(day)):%d %b}" if day0 else " the next day"
        reason = (
            f"{f'Load {nth + 1}. ' if nth else ''}{v.name} has {hours:.0f} hours of water. Leaving at {clock(depart)}{on} "
            f"{_weather_clause(risk, warned, start, back)}. "
            f"{w.name} stays {inr(slots.limit[w.id] - used[w.id, day])} litres under its limit."
        )
        out.trips.append(PlannedTrip(f"T-{number:02d}", w.id, v.id, t.id, depart, depart + leg.minutes / 60, litres,
                                     leg, reason, first_depart_h=depart, version=version))
        number += 1
    def explain():
        out.trips.sort(key=lambda t: (t.depart_h, t.id))
        out.short.clear()
        out.unmet.clear()
        _explain(out, villages, wells, tankers, days, ends, level, use, reserve, minutes, open_min, slots, late)

    explain()
    for _ in range(MENDS):
        fixed = False
        for row in list(out.short):
            v = next(v for v in villages if v.id == row["village_id"])
            j = villages.index(v)
            best = None
            for i, w in enumerate(wells):
                if calm[i][j] is None or not np.isfinite(minutes[i][j]):
                    continue
                found, _why = slots.find(w.id, sizes[0], calm[i][j].minutes, lambda r, w=w, v=v: route(w.id, v.id, r))
                if found and (best is None or found[2] < best[1][2]):
                    best = w, found
            if best is None or best[1][1] // 24 > row["by_day"]:
                continue
            w, (t, start, back, leg) = best
            slots.take(w.id, sizes[0], t.id, start, back)
            depart = start + FILL_H
            out.trips.append(PlannedTrip(
                f"T-{number:02d}", w.id, v.id, t.id, depart, depart + leg.minutes / 60, sizes[0], leg,
                f"{v.name} would fall below its reserve without this load. "
                f"{w.name} stays {inr(slots.limit[w.id] - used[w.id, int(start // 24)])} litres under its limit.",
                first_depart_h=depart, version=version))
            number += 1
            fixed = True
        if not fixed:
            break
        explain()
    return out


def _explain(out, villages, wells, tankers, days, ends, level, use, reserve, minutes, open_min, slots, late) -> None:
    """What the plan used of each limit, and the reason for every litre it leaves a village short of reserve."""
    out.use = {
        "wells": [
            {"well_id": w.id, "day": day, "used_l": slots.used[w.id, day], "limit_l": slots.limit[w.id]}
            for w in wells for day in days
        ],
        "tanker_minutes": round(sum(2 * t.route.minutes + 60 * (FILL_H + UNLOAD_H) for t in out.trips)),
        "tanker_minutes_open": round(sum(map(sum, open_min))),
    }
    load = min(t.litres for t in tankers)
    for j, v in enumerate(villages):
        short = 0.0
        when = None
        for d, day in enumerate(days):
            got = sum(t.litres for t in out.trips if t.village_id == v.id and t.arrive_h <= day * 24 + DAY_END)
            gap = reserve[j] - (level[j] + got - use[j] * ends[d])
            if gap > max(short, 1.0):
                short, when = gap, day
        if when is None:
            continue
        d = days.index(when)
        if not any(np.isfinite(row[j]) for row in minutes):
            code = "road"
        elif all(slots.limit[w.id] - slots.used[w.id, day] < load for w in wells for day in days[: d + 1]):
            code = "well"
        elif late[v.id]:
            code = "time"
        else:
            spent = sum(2 * t.route.minutes + 60 * (FILL_H + UNLOAD_H) for t in out.trips
                        if int(t.depart_h // 24) <= when)
            shortest = min(row[j] for row in minutes)
            hours = sum(map(sum, open_min[: d + 1]))
            code = "fleet" if hours and hours - spent < shortest * len(tankers) / 2 else "time"
        out.short.append({"village_id": v.id, "litres": round(short), "by_day": when, "code": code,
                          "reason": REASONS[code]})
        out.unmet[v.id] = float(round(short))
