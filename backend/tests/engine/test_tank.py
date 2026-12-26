import pytest

from app.engine import tank
from app.engine.types import Village


def village(level=10000.0, sd=2000.0):
    return Village("v", "V", "वी", 27.0, 70.0, 100, 100, 30000, level, sd, true_l=level)


def test_heat_factor():
    assert tank.heat_factor(35) == 1.0
    assert tank.heat_factor(45) == pytest.approx(1.2)
    assert tank.heat_factor(20) == 1.0


def test_advance_never_below_zero_and_raises_sd():
    v = village(level=500)
    sd = v.level_sd
    tank.advance(v, 48, 40)
    assert v.level_l == 0.0 and v.level_sd > sd


def test_hearing_half_moves_estimate_and_narrows_it():
    v = village(level=5000, sd=5000)
    tank.hear(v, "half")
    assert 5000 < v.level_l < 15000 and v.level_sd < 5000


def test_hearing_unknown_changes_nothing():
    v = village()
    tank.hear(v, "unknown")
    assert (v.level_l, v.level_sd) == (10000.0, 2000.0)


def test_deliver_stops_at_capacity():
    v = village(level=29000)
    tank.deliver(v, 5000)
    assert v.level_l == 30000


def test_p_dry_rises_with_hours_and_is_half_at_break_even():
    v = village()
    use = tank.daily_use(v, 35)
    assert tank.p_dry(v, 6, 35) < tank.p_dry(v, 24, 35) < tank.p_dry(v, 48, 35)
    v.level_l = use
    assert tank.p_dry(v, 24, 35) == pytest.approx(0.5)
    assert tank.hours_left(v, 35) == pytest.approx(24)


def test_local_supply_lowers_what_the_tank_must_give():
    v = village()
    full = tank.daily_use(v, 35)
    v.local_share = 0.75
    assert tank.daily_use(v, 35) == pytest.approx(full / 4)
