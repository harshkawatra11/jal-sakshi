"""Fit the dust model on 2023 and 2024 and save it for runtime. The ship rule decides what ranks days.

Run from backend: uv run python ../scripts/train_dust.py
"""
import json
import sys
from pathlib import Path

import numpy as np

BACKEND = Path(__file__).resolve().parents[1] / "backend"
sys.path[:0] = [str(BACKEND), str(BACKEND / "evals")]

from eval_dust import DATA, dataset, evaluate, fit, predict


def main() -> None:
    metrics = evaluate()
    data = dataset()
    x = np.vstack([data[y][1] for y in data])
    y = np.concatenate([data[y][2] for y in data])
    model = fit(x, y)
    kind = metrics["ships"]
    if kind == "gust":  # the chance then comes from a calibrated model of gust alone
        x = x[:, :1]
        model = fit(x, y, names=("gust",))
    ranking = predict(model, x) if kind == "model" else x[:, 0]
    model |= {"kind": kind, "sorted_train": sorted(float(v) for v in ranking), "train_days": len(y),
              "train_dust_days": int(y.sum()), "metrics": metrics}
    (DATA / "dust_model.json").write_text(json.dumps(model, indent=1), encoding="utf-8")
    print("ships:", kind, "days", len(y), "dust days", int(y.sum()))


if __name__ == "__main__":
    main()
