import json
from pathlib import Path

import pytest

from app.engine import dust
from app.engine.roads import CLOSE_AT

DATA = Path(__file__).parents[2] / "data"
WEEK = [f"2026-05-{d}" for d in range(27, 32)] + ["2026-06-01", "2026-06-02"]


@pytest.fixture(scope="module")
def days():
    weather = json.loads((DATA / "weather_storm.json").read_text(encoding="utf-8"))
    return dust.daily_features(weather)


@pytest.fixture(scope="module")
def model():
    return dust.load_model()


def test_storm_level_is_the_share_of_training_days_below():
    assert dust.storm_level(0.5, [0.1, 0.2, 0.6, 0.9]) == 0.5
    assert dust.storm_level(0.0, [0.1, 0.2]) == 0.0


def test_hourly_risk_peaks_at_the_level():
    out = dust.hourly_risk(0.8, [10.0] * 23 + [50.0])
    assert len(out) == 24 and max(out) == pytest.approx(0.8) and all(0 <= r <= 1 for r in out)


def test_dust_rank_uses_only_the_previous_60_days(days):
    assert days["2026-03-20"]["dust_rank"] == 0.5  # nothing to rank against
    assert 0 <= days["2026-05-30"]["dust_rank"] <= 1


def test_30_may_closes_the_unpaved_roads(days, model):
    level, chance = dust.day_level(model, days["2026-05-30"])
    assert 0 <= chance <= 1
    assert max(dust.hourly_risk(level, days["2026-05-30"]["gusts"])) >= CLOSE_AT


def test_30_may_is_the_riskiest_day_of_the_replay_week(days, model):
    levels = {d: dust.day_level(model, days[d])[0] for d in WEEK}
    assert levels["2026-05-30"] == max(levels.values()), levels


def test_saved_model_reports_both_directions_and_the_ship_rule(model):
    m = model["metrics"]
    assert set(m["directions"]) == {"train_2023_test_2024", "train_2024_test_2023"}
    beats = all(d["model"]["ap"] > max(d["month"]["ap"], d["gust"]["ap"]) for d in m["directions"].values())
    assert model["kind"] == ("model" if beats else "gust")
