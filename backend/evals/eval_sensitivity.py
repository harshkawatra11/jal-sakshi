"""How the simulated result moves when one assumption changes. Writes data/sensitivity.json.

Run from backend/:  uv run python evals/eval_sensitivity.py

Every setting uses the same seeds for both arms, so the gain is a paired difference. The planner here is
the live three-day one, so the base case is the same as the main result in data/eval.json.
"""
import json
import os
import statistics as st
import sys
from concurrent.futures import ProcessPoolExecutor
from pathlib import Path

HERE = Path(__file__).resolve().parent.parent
sys.path.insert(0, str(HERE))
SEEDS = range(101, 121)  # the seeds of the main result in eval_lab.py
BASE = {"heat": 0, "tankers": 8, "storm_days": 2, "false_rate": 0.1, "completion": 0.48, "wrong": 0.11}
SWEEP = {
    "tankers": [4, 6, 8, 10, 12],
    "false_rate": [0.0, 0.05, 0.1, 0.2, 0.3],
    "completion": [0.0, 0.15, 0.3, 0.48, 0.7, 1.0],
    "wrong": [0.0, 0.05, 0.11, 0.2, 0.3],
    "storm_days": [0, 1, 2, 3, 5],
    "heat": [0, 2, 5],
}


def one(job):
    from app.engine.lab import simulate

    arm, key, seed = job
    r = simulate(arm, seed=seed, **dict(key))
    return job, r["metrics"] | {"bills": r["counts"]["bills"]}


def main() -> None:
    settings = {(n, v): tuple(sorted((BASE | {n: v}).items())) for n, vs in SWEEP.items() for v in vs}
    jobs = [(a, k, s) for k in set(settings.values()) for a in ("rota", "jal_sakshi") for s in SEEDS]
    with ProcessPoolExecutor(max(1, (os.cpu_count() or 4) - 6)) as pool:
        got = dict(pool.map(one, jobs, chunksize=4))
    out = {}
    for (name, value), key in settings.items():
        rota, ours = ([got[(a, key, s)] for s in SEEDS] for a in ("rota", "jal_sakshi"))
        gain = [a["village_days_dry"] - b["village_days_dry"] for a, b in zip(rota, ours, strict=True)]
        mean = st.fmean(gain)
        half = 2.093 * st.stdev(gain) / len(gain) ** 0.5  # t, 19 degrees of freedom
        row = {"value": value, "gain": round(mean, 2), "gain_ci": [round(mean - half, 2), round(mean + half, 2)],
               "seeds_better": sum(g > 0 for g in gain)}
        for arm, runs in (("rota", rota), ("jal_sakshi", ours)):
            row[arm] = {m: round(st.fmean(r[m] for r in runs), 1) for m in runs[0]}
        out.setdefault(name, []).append(row)
    body = {"settings": {"base": BASE, "seeds": [SEEDS[0], SEEDS[-1]], "days": 14, "planner": "three days, as in the live service"},
            "sweep": out}
    (HERE / "data" / "sensitivity.json").write_text(json.dumps(body, indent=1) + "\n", encoding="utf-8")
    for name, rows in out.items():
        for r in rows:
            print(name, r["value"], r["rota"]["village_days_dry"], r["jal_sakshi"]["village_days_dry"],
                  r["gain"], r["gain_ci"], r["seeds_better"], r["jal_sakshi"]["bills"])


if __name__ == "__main__":
    main()
