"""72 hours played forward on a copy of the district, 20 times over, for four ways of answering a disruption.

current    today's plan carries on; trips the disruption stops are simply lost
replanned  the console's revised plan
rota       each village in turn from its nearest well, blind to levels, limits and wind
harsh      the revised plan in a worse world: 15 percent more demand, twice the delays, twice the missed loads

It is a discrete-event run: tankers wait for a free filling point, start late when the last trip was late, and
sit out closed hours. All four meet the same luck. Levels start from our estimate and its error, never from the
simulator's own answer key.
"""
import copy
import heapq
import random
from collections import defaultdict

import numpy as np

from . import replan, tank
from .allocate import FILL_POINTS, reserve_l
from .lab import rupees
from .plan import DAY_END, DAY_START, FILL_H, UNLOAD_H
from .roads import CLOSE_AT

HOURS, SEEDS, STEP_H = 72, 20, 3
PLANS = ("current", "replanned", "rota", "harsh")
MISS = 0.10  # ASSUMPTION, the lab's rate of trips that bring nothing
MOSTLY = 2  # restored means at most this many of the 22 villages are still below reserve
METRICS = ("below_reserve", "unmet_l", "restore_h", "utilisation", "travel_h", "limit_breaks", "rupees_per_l")


def fork(world):
    """A copy that can be planned and changed without touching the district."""
    w = copy.copy(world)
    w.villages = {k: copy.copy(v) for k, v in world.villages.items()}
    w.wells = {k: copy.copy(v) for k, v in world.wells.items()}
    w.planned = [copy.copy(t) for t in world.planned]
    w.waiting, w.plan_info, w.ledger = list(world.waiting), dict(world.plan_info), []
    w.meter = defaultdict(float, world.meter)
    w._progress = {k: set(v) for k, v in world._progress.items()}
    w.down = {k: list(v) for k, v in world.down.items()}
    w.well_cut, w.warnings, w.lost = dict(world.well_cut), list(world.warnings), []
    w.late, w.after_step = (lambda trip: 0.0), (lambda: None)
    return w


def disrupt(w, setting: dict) -> tuple[dict, set, list[str]]:
    """Apply a scenario to a copy. Returns closed road pieces, villages that need more, and what was done."""
    closed_since, extra, said = {}, set(), []
    well, left = setting.get("well_id"), setting.get("well_left", 1.0)
    if well and left < 1:
        w.well_cut[well] = left
        said.append(f"{w.well_name(well)} at {100 * left:.0f}% of its limit")
    out = setting.get("tankers_out", 0)
    if out:
        busy = sorted(w.tankers, key=lambda k: -sum(t.tanker_id == k for t in w.planned))
        for k in busy[:out]:
            w.down[k] = [*w.down.get(k, ()), (w.now_h, w.now_h + HOURS)]
        said.append(f"{out} tanker{'s' if out > 1 else ''} off the road")
    village = setting.get("closed_village")
    if village:
        piece = close_piece(w, village)
        if piece:
            w.closed = w.closed | {piece}
            closed_since[piece] = w.plan_version
            said.append(f"road to {w.villages[village].name} closed")
    surge = setting.get("surge", 0.0)
    if surge:
        for v in w.villages.values():
            v.surge *= 1 + surge
        extra |= set(w.villages)
        said.append(f"demand up {100 * surge:.0f}% everywhere")
    return closed_since, extra, said


def close_piece(world, village_id: str) -> tuple[int, int] | None:
    """The longest single road piece on the way from the nearest well."""
    pieces = world.geo.pieces(world._nearest_well(village_id), village_id, world.closed)
    nodes = world.geo.roads.nodes

    def far(p):
        a, b = nodes[p[0]], nodes[p[1]]
        return (a[0] - b[0]) ** 2 + (a[1] - b[1]) ** 2

    return max(pieces, key=far) if pieces else None


def rota(w) -> list[dict]:
    """Three days of the fixed rota from now, for the tankers still on the road."""
    queue, jobs = list(w.villages), []
    first = int(w.now_h // 24)
    for day in range(first, first + 3):
        free = {k: max(w.now_h, day * 24 + DAY_START) for k in w.tankers
                if not any(a <= day * 24 + 12 < b for a, b in w.down.get(k, ()))}
        while free:
            k = min(free, key=free.get)
            for n, vid in enumerate(queue):
                well = w._nearest_well(vid)
                leg = w.open_route(well, vid)
                if leg and free[k] + FILL_H + UNLOAD_H + 2 * leg.minutes / 60 <= day * 24 + DAY_END:
                    queue.append(queue.pop(n))
                    jobs.append(_job(k, well, vid, free[k], leg, w.tankers[k].litres))
                    free[k] = jobs[-1]["start"] + FILL_H + UNLOAD_H + 2 * leg.minutes / 60
                    break
            else:
                del free[k]
    return jobs


def _job(tanker, well, village, start, leg, litres) -> dict:
    return {"tanker": tanker, "well": well, "village": village, "start": start, "drive_h": leg.minutes / 60,
            "km": leg.km, "litres": litres}


def from_trips(trips) -> list[dict]:
    return [_job(t.tanker_id, t.well_id, t.village_id, t.depart_h - FILL_H, t.route, t.litres) for t in trips]


def run_once(w, jobs, seed: int, harsh: bool = False) -> dict:
    """One seeded 72 hours."""
    now, ids = w.now_h, list(w.villages)
    luck = random.Random(f"sim:{seed}")
    villages = [w.villages[v] for v in ids]
    level = np.array([min(v.capacity_l, max(0.0, luck.gauss(v.level_l, v.level_sd))) for v in villages])
    factor = np.array([max(0.6, luck.gauss(1.0, tank.DEMAND_ERR)) for _ in ids]) * (1.15 if harsh else 1.0)
    shut = [w._plan_risk(now + h) >= CLOSE_AT for h in range(HOURS + 24)]
    came = np.zeros((len(ids), HOURS + 1))
    points = {k: [0.0] * FILL_POINTS for k in w.wells}
    queue: list = []
    by_tanker = defaultdict(list)
    for j in sorted(jobs, key=lambda j: j["start"]):
        by_tanker[j["tanker"]].append(j)
    for k, mine in by_tanker.items():
        heapq.heappush(queue, (mine[0]["start"], k, 0))
    busy_h = travel = money = poured = 0.0
    drawn = defaultdict(float, w.meter)
    nth = defaultdict(int)
    while queue:
        at, k, i = heapq.heappop(queue)
        j = by_tanker[k][i]
        while at - now < HOURS and shut[int(at - now)]:
            at = float(int(at) + 1)
        nth[j["village"]] += 1
        draw = random.Random(f"sim:{seed}:{j['village']}:{nth[j['village']]}")
        slow = 1 + abs(draw.gauss(0, 0.12)) * (2 if harsh else 1)
        missed = draw.random() < MISS * (2 if harsh else 1)
        point = min(range(FILL_POINTS), key=points[j["well"]].__getitem__)
        begin = max(at, points[j["well"]][point])
        points[j["well"]][point] = begin + FILL_H
        arrive = begin + FILL_H + j["drive_h"] * slow
        back = arrive + UNLOAD_H + j["drive_h"] * slow
        if back % 24 > DAY_END + 1 or back // 24 > begin // 24:  # the working day is over
            following = by_tanker[k][i + 1] if i + 1 < len(by_tanker[k]) else None
            if following:
                heapq.heappush(queue, (max(following["start"], at), k, i + 1))
            continue
        drawn[j["well"], int(begin // 24)] += j["litres"]
        busy_h += back - begin
        travel += 2 * j["drive_h"] * slow
        h = int(np.ceil(arrive - now))
        if not missed and h <= HOURS:
            came[ids.index(j["village"]), max(h, 1)] += j["litres"]
            poured += j["litres"]
        money += rupees(j["km"])
        if i + 1 < len(by_tanker[k]):
            heapq.heappush(queue, (max(by_tanker[k][i + 1]["start"], back), k, i + 1))
    reserve = np.array([reserve_l(v, w.tmax(int(now // 24))) for v in villages])
    cap = np.array([v.capacity_l for v in villages])
    unmet, low = 0.0, np.zeros(HOURS + 1)
    low[0] = (level < reserve).sum()
    touched = np.zeros(len(ids), bool)
    rates = {t: np.array([tank.daily_use(v, t) / 24 for v in villages])
             for t in {w.tmax(int((now + h) // 24)) for h in range(HOURS)}}
    for h in range(1, HOURS + 1):
        left = level - rates[w.tmax(int((now + h - 1) // 24))] * factor
        unmet += float(np.maximum(0, -left).sum())
        level = np.minimum(cap, np.maximum(0, left) + came[:, h])
        low[h] = (level < reserve).sum()
        if h >= 24:
            touched |= level < reserve
    days = defaultdict(float)
    for (well, day), litres in drawn.items():
        if day >= now // 24:
            days[well, day] += max(0.0, litres - w.safe_l(well))
    late = np.flatnonzero(low > MOSTLY)
    shifts = sum(max(0.0, min(d * 24 + DAY_END, now + HOURS) - max(d * 24 + DAY_START, now))
                 for d in range(int(now // 24), int(now // 24) + 4))
    crew = sum(1 for k in w.tankers if not any(a <= now < b for a, b in w.down.get(k, ())))
    return {
        "below_reserve": float(touched.sum()), "unmet_l": unmet,
        "restore_h": float(min(HOURS, late[-1] + 1)) if len(late) else 0.0,
        "utilisation": 100 * busy_h / max(crew * shifts, 1), "travel_h": travel,
        "limit_breaks": float(sum(x > 1 for x in days.values())),
        "rupees_per_l": money / max(poured, 1), "low": low, "trips": len(jobs),
    }


def run(world, setting: dict, seeds: int = SEEDS, on=lambda share: None) -> dict:
    """The four plans side by side. world is not changed."""
    w = fork(world)
    before = replan.active(w)
    closed_since, extra, said = disrupt(w, setting)
    bad = replan.broken(w, closed_since)
    revised = replan.propose(w, bad, extra) if bad or extra else None
    current = from_trips([t for t in before if t.id not in bad])
    better = from_trips(revised["keep"] + revised["plan"].trips) if revised else current
    jobs = {"current": current, "replanned": better, "rota": rota(w), "harsh": better}
    rows = {}
    for n, name in enumerate(PLANS):
        runs = [run_once(w, jobs[name], s, harsh=name == "harsh") for s in range(1, seeds + 1)]
        on((n + 1) / len(PLANS))
        curves = np.array([r["low"][::STEP_H] for r in runs])
        rows[name] = {
            "trips": len(jobs[name]),
            "metrics": {
                m: {"mean": round(float(np.mean([r[m] for r in runs])), 3),
                    "p10": round(float(np.percentile([r[m] for r in runs], 10)), 3),
                    "p90": round(float(np.percentile([r[m] for r in runs], 90)), 3)}
                for m in METRICS
            },
            "below_by_hour": [round(float(x), 2) for x in curves.mean(axis=0)],
            "seeds": [round(r["below_reserve"], 1) for r in runs],
        }
    return {
        "setting": setting, "said": said, "seeds": seeds, "hours": HOURS, "step_h": STEP_H,
        "stopped": len(bad), "changed": len(revised["changes"]) if revised else 0,
        "short": revised["plan"].short if revised else [], "plans": rows,
    }
