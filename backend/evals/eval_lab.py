"""Three ways of running the tankers over 14 days, 20 seeds, plus how long planning takes.

Writes the "lab" and "timing" blocks of data/eval.json. Run: uv run python evals/eval_lab.py
"""
import os
import platform
import random
import sys
import time
from concurrent.futures import ProcessPoolExecutor
from datetime import date
from pathlib import Path

import numpy as np

ROOT = Path(__file__).resolve().parents[1]
sys.path[:0] = [str(ROOT), str(ROOT / "evals")]

from eval_checks import save

from app.engine import simulate as simulation
from app.engine import tank
from app.engine.allocate import make_plan
from app.engine.geo import geo
from app.engine.lab import ARMS, COMPLETION, DAYS, WRONG, simulate
from app.engine.ops import Ops
from app.engine.types import Tanker, Village, Well
from app.engine.world import World

SEEDS = list(range(101, 121))  # fresh after the rule change
OLD_SEEDS = list(range(1, 21))  # the first rules were measured on these; the planner's settings were chosen on 1 to 16
FRESH_SEEDS = list(range(201, 221))  # used once, after every setting was fixed
REASONS = ("held_paper", "held_no", "held_c8", "disputed", "unreached_open", "unreached_cleared")
BASE = {"heat": 0.0, "tankers": 8, "storm_days": 2, "false_rate": 0.1}
METRICS = ("village_days_dry", "litres_per_tanker_hour", "rupees_paid_undelivered", "litres_over_limit",
           "rupees_held_honest")
IDEAL = {"completion": 1.0, "wrong": 0.0}
# case -> arm name -> (arm, extra settings)
CASES = {
    "realistic": {a: (a, {}) for a in ARMS} | {"planner_no_calls": ("planner_only", {})},
    "ideal": {a: (a, IDEAL) for a in ARMS},
    "automated_calls_30": {a: (a, {"completion": 0.30}) for a in ARMS},
    "only_perfect_paper": {a: (a, {"kinds": ("no_water",)}) for a in ARMS},
    # the same three-day programme solved in whole numbers
    "exact_allocator": {"jal_sakshi": ("jal_sakshi", {"whole": True}),
                        "planner_no_calls": ("planner_only", {"whole": True})},
    # the first live planner: two days ahead, one weighted cost, no learned demand
    "first_planner": {"jal_sakshi": ("jal_sakshi", {"whole": True, "planner": "two_day", "learn": False}),
                      "planner_no_calls": ("planner_only", {"whole": True, "planner": "two_day", "learn": False})},
    "no_false_trips": {a: (a, {"false_rate": 0.0}) for a in ARMS},
}

OLD_CASES = ("realistic", "automated_calls_30", "ideal")
FRESH_CASES = ("realistic", "exact_allocator", "first_planner")

def one_seed(seed: int) -> dict:
    out = {}
    # the old seeds are only there to separate the rule change from the seeds, so they run fewer cases
    for case in CASES if seed in SEEDS else OLD_CASES if seed in OLD_SEEDS else FRESH_CASES:
        for name, (arm, extra) in CASES[case].items():
            result = simulate(arm, seed=seed, **(BASE | extra))
            c = result["counts"]
            honest = max(c["honest_bills"], 1)
            looked = c["held"] + c["disputed"] + c["unreached_open"] + c["cleared_by_engineer"]
            out[case, name] = result["metrics"] | {
                "village_dry_share": result["metrics"]["village_days_dry"] / (22 * DAYS),
                "bills": c["bills"],
                "engineer_bills_per_day": looked / DAYS,
                "honest_held_share": sum(c[f"honest_{r}"] for r in REASONS if r != "unreached_cleared") / honest,
                **{f"honest_share_{r}": c[f"honest_{r}"] / honest for r in REASONS},
                **{f"per_day_{k}": c[k] / DAYS for k in ("held", "disputed", "unreached_open", "cleared_by_engineer")},
            }
    return out


def cases_for(results, names) -> dict:
    keys = list(next(iter(results[0].values())))
    return {
        case: {name: {m: spread([r[case, name][m] for r in results]) for m in keys} for name in arms}
        for case, arms in ((n, CASES[n]) for n in names)
    }


def spread(values) -> dict:
    return {"mean": round(float(np.mean(values)), 4), "p5": round(float(np.percentile(values, 5)), 4),
            "p95": round(float(np.percentile(values, 95)), 4)}


def synthetic(n: int, seed: int = 1):
    """n villages on random road points, with real village sizes resampled, and fleet and wells scaled to match."""
    world, rng = World(seed=seed), random.Random(f"scale:{n}")
    roads = geo().roads
    real = list(world.villages.values())
    villages, node = [], {}
    for i in range(n):
        like = rng.choice(real)
        vid = f"s{i}"
        node[vid] = rng.randrange(len(roads.nodes))
        lat, lon = roads.nodes[node[vid]]
        v = Village(vid, vid, "", lat, lon, like.people, like.animals, like.capacity_l, 0, like.level_sd, 0,
                    local_share=like.local_share)
        v.level_l = min(0.95 * v.capacity_l, tank.daily_use(v, 43.5) * rng.uniform(34, 68) / 24)
        villages.append(v)
    scale = n / 22
    wells = [Well(w.id, w.name, w.lat, w.lon, w.safe_l_day * scale) for w in world.wells.values()]
    tankers = [Tanker(f"K{i}", f"RJ99 GA {i:04d}", 5000) for i in range(round(8 * scale))]
    return villages, wells, tankers, node


def time_synthetic(n: int) -> dict:
    villages, wells, tankers, node = synthetic(n)
    g, cache = geo(), {}

    def route(well, village, risk=0.0):
        if (well, village) not in cache:
            cache[well, village] = g.roads.route(g.node[well], node[village])
        return cache[well, village]

    def once():
        start = time.perf_counter()
        plan = make_plan(17.0, villages, wells, tankers, lambda d: 43.5, lambda h: 0.0, route)
        return time.perf_counter() - start, len(plan.trips)

    cold, trips = once()
    warm = sorted(once()[0] for _ in range(3))[1]
    return {"villages": n, "tankers": len(tankers), "trips": trips, "plan_s_with_routing": round(cold, 3),
            "plan_s": round(warm, 3)}


def time_console() -> dict:
    """One forecast, one replan after a well loses water, and one 20-seed simulation of 72 hours."""
    took = {"forecast": [], "replan": [], "simulate": []}

    def clock(name, act):
        start = time.perf_counter()
        act()
        took[name].append(time.perf_counter() - start)

    for seed in SEEDS[:8]:
        ops = Ops(World(seed=seed))
        ops.approve([t.id for t in ops.world.planned if not t.approved])
        clock("forecast", ops._forecasts)
        clock("replan", lambda ops=ops: ops.report("well_drop", "biramsar", 0.4, 24))
        if seed < SEEDS[3]:
            clock("simulate", lambda ops=ops: simulation.run(ops.world, {"tankers_out": 2}))
    return {f"{k}_p50_s": round(float(np.percentile(v, 50)), 3) for k, v in took.items()}


def timing() -> dict:
    g = geo()
    world = World(seed=1)
    world.make_plan()  # fills the route cache, as a running server's would be
    plans = []
    for seed in SEEDS:
        world = World(seed=seed)
        start = time.perf_counter()
        world.make_plan()
        plans.append(time.perf_counter() - start)
    rng = random.Random(1)
    wells = [w["id"] for w in g.places["wells"]]
    places = [v["id"] for v in g.places["villages"]]
    routes = []
    for _ in range(200):
        a, b = g.node[rng.choice(wells)], g.node[rng.choice(places)]
        start = time.perf_counter()
        g.roads.route(a, b)
        routes.append((time.perf_counter() - start) * 1000)
    return {
        "date": date.today().isoformat(),
        "command": "uv run python evals/eval_lab.py",
        "machine": f"{platform.processor()}, {os.cpu_count()} logical processors",
        "plan_p50_s": round(float(np.percentile(plans, 50)), 3),
        "plan_p95_s": round(float(np.percentile(plans, 95)), 3),
        "plan_runs": len(plans),
        "route_p50_ms": round(float(np.percentile(routes, 50)), 2),
        "route_runs": len(routes),
        "road_nodes": len(g.roads.nodes),
        **time_console(),
        "plan_by_villages": [time_synthetic(n) for n in (22, 100, 300)],
    }


def main() -> None:
    if "--timing-only" in sys.argv:
        save("timing", timing())
        return
    started = time.perf_counter()
    with ProcessPoolExecutor(min(7, os.cpu_count() or 2)) as pool:
        runs = list(pool.map(one_seed, SEEDS + OLD_SEEDS + FRESH_SEEDS))
    results, old, fresh = runs[:20], runs[20:40], runs[40:]
    cases = cases_for(results, CASES)
    block = {
        "date": date.today().isoformat(),
        "command": "uv run python evals/eval_lab.py",
        "seeds": SEEDS,
        "settings": BASE | {"days": DAYS, "call_completion": COMPLETION, "wrong_answers": WRONG,
                            "allocator": "three days, solved then rounded, as in the live service; exact_allocator is whole-number, "
                                         "first_planner is the version live until 30 December 2026",
                            "note": "on a simulated district"},
        "cases": cases,
        "old_seeds": {"seeds": OLD_SEEDS, "cases": cases_for(old, OLD_CASES)},
        "fresh_seeds": {"seeds": FRESH_SEEDS, "cases": cases_for(fresh, FRESH_CASES)},
        "seeds_better_than_first_planner": {
            name: sum(r["exact_allocator", "jal_sakshi"]["village_days_dry"]
                      < r["first_planner", "jal_sakshi"]["village_days_dry"] for r in rows)
            for name, rows in (("seeds", results), ("fresh_seeds", fresh))
        },
        "run_seconds": round(time.perf_counter() - started, 1),
    }
    save("lab", block)
    for label, table in (("new", cases), ("fresh", block["fresh_seeds"]["cases"])):
        for case, arms in table.items():
            for name, row in arms.items():
                if name in ("jal_sakshi", "planner_no_calls") or case == "realistic":
                    print(label, case, name, {m: (v["mean"], v["p5"], v["p95"]) for m, v in row.items()
                                              if name == "jal_sakshi" or m in METRICS})
    print(block["run_seconds"], "s")
    if "--lab-only" in sys.argv:
        return
    times = timing()  # measured after the worker processes have gone
    save("timing", times)
    print(times)


if __name__ == "__main__":
    main()
