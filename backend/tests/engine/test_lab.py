import json
import time

import pytest

from app.engine.lab import run_lab, simulate

ARMS = {"rota", "storm_rota", "jal_sakshi"}
METRICS = {"village_days_dry", "litres_per_tanker_hour", "rupees_paid_undelivered", "litres_over_limit"}


def run(**kw):
    args = {"heat": 1.0, "tankers": 8, "storm_days": 2, "false_rate": 0.1, "seed": 3} | kw
    return run_lab(**args)


@pytest.fixture(scope="module")
def base():
    return run()


def test_shape_for_two_maps_side_by_side(base):
    assert set(base["arms"]) == ARMS and len(base["storm_days_at"]) == 2
    assert base["settings"]["tankers"] == 8 and base["settings"]["days"] == 14
    for arm in base["arms"].values():
        assert METRICS <= set(arm["metrics"]) and len(arm["days"]) == 14
        villages = arm["days"][0]["villages"]
        assert len(villages) == 22
        assert all(0 <= v["level"] <= 1 and isinstance(v["dry"], bool) for v in villages)
        assert arm["metrics"]["village_days_dry"] == sum(v["dry"] for d in arm["days"] for v in d["villages"])
    text = json.dumps(base)
    assert "true_l" not in text and "truth" not in text


def test_same_inputs_give_the_same_result(base):
    assert run() == base


def test_it_is_quick_enough_to_call_live():
    run(seed=11)  # warms the places and routes, as a running server has
    took = []
    for _ in range(3):  # the best of three, so that other work on the machine does not decide the test
        start = time.perf_counter()
        run(seed=12)
        took.append(time.perf_counter() - start)
    assert min(took) < 3  # 14 mornings, each planned three days ahead


@pytest.mark.parametrize(
    "bad",
    [{"heat": -1}, {"heat": 5.5}, {"tankers": 3}, {"tankers": 13}, {"storm_days": 6}, {"false_rate": 0.31}],
)
def test_out_of_range_is_refused(bad):
    with pytest.raises(ValueError):
        run(**bad)


def test_no_false_trips_means_nothing_paid_for_nothing():
    out = run(false_rate=0.0)
    assert all(a["metrics"]["rupees_paid_undelivered"] == 0 for a in out["arms"].values())


def test_every_arm_meets_the_same_storms_and_false_trips():
    a = simulate("rota", heat=0, tankers=8, storm_days=2, false_rate=0.1, seed=4)
    b = simulate("storm_rota", heat=0, tankers=8, storm_days=2, false_rate=0.1, seed=4)
    assert a["storm_days_at"] == b["storm_days_at"]
    shared = set(a["false_trips"]) & set(b["trip_keys"])
    assert shared and shared <= set(b["false_trips"])


def test_the_planner_stays_inside_well_limits(base):
    assert base["arms"]["jal_sakshi"]["metrics"]["litres_over_limit"] == 0


def test_ideal_calls_never_pay_for_a_trip_that_did_not_happen():
    out = simulate("jal_sakshi", heat=0, tankers=8, storm_days=1, false_rate=0.2, seed=2, completion=1.0, wrong=0.0)
    assert out["metrics"]["rupees_paid_undelivered"] == 0


def test_unreached_bills_are_cleared_by_the_engineer_and_add_doubt():
    out = simulate("jal_sakshi", heat=0, tankers=8, storm_days=0, false_rate=0.0, seed=2, completion=0.0)
    assert out["counts"]["cleared_by_engineer"] == out["counts"]["bills"] > 0
    assert out["counts"]["held"] == 0


def test_well_meter_mismatch_never_holds_but_stops_auto_clearing():
    kw = {"heat": 0, "tankers": 8, "storm_days": 0, "false_rate": 0.3, "seed": 5, "kinds": ("never_pumped",)}
    silent = simulate("jal_sakshi", completion=0.0, **kw)["counts"]
    assert silent["held"] == 0 and silent["unreached_open"] > 0
    truthful = simulate("jal_sakshi", completion=1.0, wrong=0.0, **kw)["counts"]
    assert truthful["unreached_open"] == 0 and truthful["honest_held_no"] == 0


def test_an_overlapping_claim_holds_an_honest_trip_with_it():
    out = simulate("jal_sakshi", heat=0, tankers=8, storm_days=0, false_rate=0.3, seed=5, kinds=("overlapping",))
    counts = out["counts"]
    assert 0 < counts["honest_held_paper"] <= len(out["false_trips"])


def test_every_bill_ends_in_exactly_one_place():
    c = simulate("jal_sakshi", heat=0, tankers=8, storm_days=2, false_rate=0.1, seed=7)["counts"]
    ends = ("cleared", "cleared_by_engineer", "unreached_open", "held", "disputed")
    assert sum(c[k] for k in ends) == c["bills"]
    assert c["held"] == c["held_paper"] + c["held_no"] + c["held_c8"]
