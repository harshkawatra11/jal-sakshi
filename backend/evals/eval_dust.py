"""Score the dust model against airport reports: train on one year, test on the other, both ways.

Writes the "dust" block of data/eval.json. Run: uv run python evals/eval_dust.py
"""
import csv
import json
import re
import sys
import warnings
from datetime import date
from pathlib import Path

import numpy as np
from sklearn.linear_model import LogisticRegression
from sklearn.metrics import average_precision_score, brier_score_loss, precision_recall_curve
from sklearn.model_selection import StratifiedKFold
from sklearn.preprocessing import StandardScaler

ROOT = Path(__file__).resolve().parents[1]
sys.path.insert(0, str(ROOT))

from app.engine.dust import FEATURES, daily_features

DATA = ROOT / "data"
DUST = re.compile(r"\s[-+]?(?:VC|BL|DR)?(?:DU|DS|SS|SA)\b")
TREND = re.compile(r"\s(?:TEMPO|BECMG|RMK)\b")  # what follows is a forecast or a remark, not an observation
YEARS = ("2023", "2024")
# C is the setting the plan names; scikit-learn 1.10 only warns that it will be renamed.
warnings.filterwarnings("ignore", message=".*'C' was deprecated.*", category=FutureWarning)
SEED, RESAMPLES = 7, 1000


def labels(observed_only: bool = True) -> dict[str, int]:
    days: dict[str, int] = {}
    with open(DATA / "metar_jsm.csv", encoding="utf-8") as f:
        for r in csv.DictReader(f):
            text = TREND.split(r["metar"])[0] if observed_only else r["metar"]
            day = r["valid"][:10]
            days[day] = max(days.get(day, 0), int(bool(DUST.search(text))))
    return days


def dataset(observed_only: bool = True) -> dict[str, tuple]:
    """year -> (dates, features, labels), for days on which the airport reported anything."""
    weather = json.loads((DATA / "weather_train.json").read_text(encoding="utf-8"))
    rows, seen = daily_features(weather), labels(observed_only)
    out = {}
    for year in YEARS:
        dates = sorted(d for d in seen if d.startswith(year) and d in rows)
        x = np.array([[rows[d][f] for f in FEATURES] for d in dates])
        out[year] = (dates, x, np.array([seen[d] for d in dates]))
    return out


def _logistic(x, y):
    scaler = StandardScaler().fit(x)
    model = LogisticRegression(class_weight="balanced", C=0.5, max_iter=5000).fit(scaler.transform(x), y)
    return scaler, model


def fit(x, y, names=FEATURES) -> dict:
    """Logistic model plus Platt scaling fitted on out-of-fold training scores."""
    oof = np.zeros(len(y))
    for train, test in StratifiedKFold(5, shuffle=True, random_state=SEED).split(x, y):
        scaler, model = _logistic(x[train], y[train])
        oof[test] = model.decision_function(scaler.transform(x[test]))
    platt = LogisticRegression(C=1e6, max_iter=5000).fit(oof[:, None], y)
    scaler, model = _logistic(x, y)
    return {
        "features": list(names),
        "coef": model.coef_[0].tolist(),
        "intercept": float(model.intercept_[0]),
        "mean": scaler.mean_.tolist(),
        "scale": scaler.scale_.tolist(),
        "platt": [float(platt.coef_[0, 0]), float(platt.intercept_[0])],
    }


def predict(m: dict, x) -> np.ndarray:
    z = m["intercept"] + ((x - np.array(m["mean"])) / np.array(m["scale"])) @ np.array(m["coef"])
    return 1 / (1 + np.exp(-(m["platt"][0] * z + m["platt"][1])))


def recall_at_half_precision(y, score) -> float:
    precision, recall, _ = precision_recall_curve(y, score)
    return float(max((r for p, r in zip(precision, recall, strict=True) if p >= 0.5), default=0.0))


def _interval(values) -> list[float]:
    return [round(float(v), 3) for v in np.percentile(values, [2.5, 97.5])]


def score(y, rank, prob, draws) -> dict:
    """rank orders the days (for precision and recall), prob is the stated chance (for Brier)."""
    stats = {"ap": average_precision_score, "recall_at_p50": recall_at_half_precision}
    out = {name: round(float(fn(y, rank)), 3) for name, fn in stats.items()}
    out["brier"] = round(float(brier_score_loss(y, prob)), 4)
    for name, fn in stats.items():
        out[f"{name}_ci"] = _interval([fn(y[i], rank[i]) for i in draws])
    out["brier_ci"] = _interval([np.mean((prob[i] - y[i]) ** 2) for i in draws])
    return out


def direction(train, test) -> dict:
    (dates_a, xa, ya), (dates_b, xb, yb) = train, test
    rng = np.random.default_rng(SEED)
    draws = []
    while len(draws) < RESAMPLES:
        i = rng.integers(0, len(yb), len(yb))
        if yb[i].any():
            draws.append(i)

    prob = predict(fit(xa, ya), xb)

    month_a = np.array([int(d[5:7]) for d in dates_a])
    share = {m: float(ya[month_a == m].mean()) if (month_a == m).any() else float(ya.mean()) for m in range(1, 13)}
    month = np.array([share[int(d[5:7])] for d in dates_b])

    gust_a, gust_b = xa[:, 0], xb[:, 0]

    def f1(t):
        hit = ((gust_a > t) & (ya == 1)).sum()
        return 2 * hit / max((gust_a > t).sum() + ya.sum(), 1)

    cut = float(max(np.unique(gust_a), key=f1))
    above = float(ya[gust_a > cut].mean()) if (gust_a > cut).any() else float(ya.mean())
    below = float(ya[gust_a <= cut].mean())
    rule = np.where(gust_b > cut, above, below)
    flagged = gust_b > cut

    result = {
        "test_days": len(yb),
        "test_dust_days": int(yb.sum()),
        "train_dust_days": int(ya.sum()),
        "model": score(yb, prob, prob, draws),
        "month": score(yb, month, month, draws),
        # ranked by the gust itself, which is the harder baseline to beat than a yes or no rule
        "gust": score(yb, gust_b, rule, draws),
        "gust_threshold_kmh": round(cut, 1),
        "gust_rule_precision": round(float(yb[flagged].mean()), 3) if flagged.any() else 0.0,
        "gust_rule_recall": round(float(yb[flagged].sum() / yb.sum()), 3),
    }
    for other in ("month", "gust"):
        rival = month if other == "month" else gust_b
        gaps = [average_precision_score(yb[i], prob[i]) - average_precision_score(yb[i], rival[i]) for i in draws]
        result[f"ap_gain_over_{other}_ci"] = _interval(gaps)
    return result


def evaluate(observed_only: bool = True) -> dict:
    data = dataset(observed_only)
    directions = {f"train_{a}_test_{b}": direction(data[a], data[b]) for a, b in (YEARS, YEARS[::-1])}
    beats = all(d["model"]["ap"] > max(d["month"]["ap"], d["gust"]["ap"]) for d in directions.values())
    return {"directions": directions, "ships": "model" if beats else "gust"}


def main() -> None:
    result = evaluate()
    check = evaluate(observed_only=False)
    result |= {
        "date": date.today().isoformat(),
        "seed": SEED,
        "resamples": RESAMPLES,
        "target": "airport reported dust that day (METAR observation, forecast groups removed)",
        "with_forecast_groups_counted": {
            "ships": check["ships"],
            "ap": {k: {n: v[n]["ap"] for n in ("model", "month", "gust")} for k, v in check["directions"].items()},
        },
    }
    path = DATA / "eval.json"
    everything = json.loads(path.read_text(encoding="utf-8")) if path.exists() else {}
    everything["dust"] = result
    path.write_text(json.dumps(everything, indent=1), encoding="utf-8")
    print(json.dumps(result, indent=1))


if __name__ == "__main__":
    main()
