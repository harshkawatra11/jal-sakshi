"""Storm risk by day and hour. Fitting lives in scripts/train_dust.py, so runtime needs no scikit-learn.

Open-Meteo's dust field reads far too high at Jaisalmer, so it is used only as a rank among the
previous 60 days. Ground truth is what the airport reported.
"""
import json
from bisect import bisect_left
from math import cos, exp, pi, sin
from pathlib import Path

MODEL_PATH = Path(__file__).parents[2] / "data" / "dust_model.json"
FEATURES = ("gust", "tmax", "rain7", "soil_min", "dust_rank", "month_sin", "month_cos")
RANK_DAYS = 60


def daily_features(weather: dict) -> dict[str, dict]:
    """Hourly weather (Open-Meteo field names) to one feature row per day, in date order."""
    rows: dict[str, dict] = {}
    for i, stamp in enumerate(weather["time"]):
        d = rows.setdefault(stamp[:10], {"gusts": [], "temps": [], "rain": 0.0, "soil": [], "dust": []})
        d["gusts"].append(weather["wind_gusts_10m"][i] or 0.0)
        d["temps"].append(weather["temperature_2m"][i])
        d["rain"] += weather["precipitation"][i] or 0.0
        d["soil"].append(weather["soil_moisture_0_to_7cm"][i])
        d["dust"].append(weather["dust"][i])
    out, rains, dusts = {}, [], []
    for day in sorted(rows):
        d = rows[day]
        rains.append(d["rain"])
        peak = max((x for x in d["dust"] if x is not None), default=0.0)
        past = dusts[-RANK_DAYS:]
        month = int(day[5:7])
        out[day] = {
            "gust": max(d["gusts"]),
            "tmax": max((x for x in d["temps"] if x is not None), default=35.0),
            "rain7": sum(rains[-7:]),
            "soil_min": min((x for x in d["soil"] if x is not None), default=0.05),
            "dust_rank": sum(x < peak for x in past) / len(past) if past else 0.5,
            "month_sin": sin(2 * pi * month / 12),
            "month_cos": cos(2 * pi * month / 12),
            "gusts": d["gusts"],
        }
        dusts.append(peak)
    return out


def load_model(path: Path = MODEL_PATH) -> dict:
    return json.loads(Path(path).read_text(encoding="utf-8"))


def _sigmoid(z: float) -> float:
    return 1 / (1 + exp(-z))


def day_probability(model: dict, row: dict) -> float:
    """Calibrated chance that the airport reports dust that day."""
    z = model["intercept"] + sum(
        c * (row[f] - mean) / scale
        for f, c, mean, scale in zip(model["features"], model["coef"], model["mean"], model["scale"], strict=True)
    )
    a, b = model["platt"]
    return _sigmoid(a * z + b)


def storm_level(p_day: float, sorted_train: list[float]) -> float:
    return bisect_left(sorted_train, p_day) / len(sorted_train)


def day_level(model: dict, row: dict) -> tuple[float, float]:
    """(storm level 0 to 1, chance of reported dust). The level ranks today against the training days."""
    p = day_probability(model, row)
    score = p if model["kind"] == "model" else row["gust"]
    return storm_level(score, model["sorted_train"]), p


def hourly_risk(level: float, gusts: list[float]) -> list[float]:
    """Spread the day's storm level over hours by gust strength squared. An assumption, labelled MODEL."""
    top = max(max(gusts), 1.0)
    return [level * (g / top) ** 2 for g in gusts]
