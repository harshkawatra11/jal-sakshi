"""Is the forecast's 80 percent band honest? Each forecast is made once, then the district runs on.

Writes the "forecast" block of data/eval.json. Run: uv run python evals/eval_forecast.py
Every proposed trip is approved. The forecast never sees the simulator's true levels; this script does, to score it.
"""
import os
import sys
from concurrent.futures import ProcessPoolExecutor
from datetime import date
from pathlib import Path

import numpy as np

sys.path.insert(0, str(Path(__file__).resolve().parent.parent))
from app.engine.forecast import Z80
from app.engine.ops import Ops
from app.engine.world import World
from evals.eval_checks import save

SEEDS = list(range(101, 121))
AT = (6, 12, 24, 36, 48)


def one_seed(seed: int) -> list[list[float]]:
    ops = Ops(World(seed=seed))
    w = ops.world
    ops.approve([t.id for t in w.planned if not t.approved])
    made = ops._forecasts()[0]
    rows, start = [], w.now_h
    for h in AT:
        w.tick(int(h - (w.now_h - start)))
        for i, v in enumerate(made.villages):
            mean, sd = made.mean[i, h], made.sd[i, h]
            low, high = max(0.0, mean - Z80 * sd), min(v.capacity_l, mean + Z80 * sd)
            rows.append([h, abs(v.true_l - mean) / v.capacity_l, float(low - 1 <= v.true_l <= high + 1),
                         float((v.true_l < made.reserve[i]) == (made.p_low[i, h] >= 0.5))])
    return rows


def main() -> None:
    with ProcessPoolExecutor(min(6, os.cpu_count() or 2)) as pool:
        rows = np.array([r for part in pool.map(one_seed, SEEDS) for r in part])
    block = {
        "date": date.today().isoformat(), "command": "uv run python evals/eval_forecast.py", "seeds": SEEDS,
        "villages": 22, "band": 0.8, "readings": len(rows),
        "by_hour": [
            {"hour": h, "mean_error_share": round(float(rows[rows[:, 0] == h, 1].mean()), 3),
             "inside_band": round(float(rows[rows[:, 0] == h, 2].mean()), 3),
             "reserve_call_right": round(float(rows[rows[:, 0] == h, 3].mean()), 3)} for h in AT
        ],
        "inside_band": round(float(rows[:, 2].mean()), 3),
        "note": "on a simulated district; the error is a share of the tank",
    }
    save("forecast", block)
    print(block)


if __name__ == "__main__":
    main()
