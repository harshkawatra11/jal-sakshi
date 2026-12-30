"""The operations layer: forecasts, events, the smallest replan, autonomy levels and what is never decided alone."""
import json
from itertools import pairwise

import pytest

from app.engine import replan, simulate, tank
from app.engine.forecast import Forecast, demand_parts
from app.engine.ops import Ops, Stale
from app.engine.plan import FILL_H
from app.engine.world import World


@pytest.fixture
def ops():
    return Ops(World(seed=1))


def approve(ops, n=6):
    for r in [r for r in ops.recommendations() if r["kind"] == "dispatch"][:n]:
        ops.recommend(r["id"], "approve")


def firm(ops):
    return [t for t in ops.world.planned if t.approved]


# forecast


def test_a_sensor_moves_the_estimate_more_than_a_resident():
    a, b = Ops(World(seed=1)), Ops(World(seed=1))
    before = a.world.villages["kanoi"].level_l
    share = before / a.world.villages["kanoi"].capacity_l - 0.12
    a.observe("kanoi", "sensor", share)
    b.observe("kanoi", "resident", share)
    va, vb = a.world.villages["kanoi"], b.world.villages["kanoi"]
    assert before - va.level_l > before - vb.level_l > 0 and va.level_sd < vb.level_sd


def test_forecast_bands_widen_and_water_raises_them(ops):
    f = ops.forecast("lanela")
    p, q = f["approved"], f["planned"]
    k = ops.forecast("kanoi")["approved"]
    assert len(p["level"]) == 73 and k["high"][30] - k["low"][30] > k["high"][0] - k["low"][0]
    assert q["unmet_72h_l"] < p["unmet_72h_l"] and q["p_dry_48h"] < p["p_dry_48h"]
    assert all(low <= x <= high for low, x, high in zip(p["low"], p["level"], p["high"], strict=True))


def test_an_empty_tank_is_near_certain_not_even_odds(ops):
    v = ops.world.villages["lanela"]
    v.level_l, v.level_sd = 0.0, 100.0
    f = Forecast([v], [], ops.world.now_h, ops.world.tmax)
    assert f.summary("lanela")["p_dry_48h"] > 0.95


def test_demand_parts_add_up(ops):
    v = ops.world.villages["sam"]
    v.surge, v.learned = 1.2, 1.05
    assert sum(p["litres"] for p in demand_parts(v, 43.5)) == pytest.approx(tank.daily_use(v, 43.5), abs=4)


def test_readings_teach_the_demand():
    ops = Ops(World(seed=1))
    v = ops.world.villages["damodara"]
    for _ in range(6):
        ops.tick(6)
        ops.observe("damodara", "sensor", max(0.0, v.level_l / v.capacity_l - 0.03))
    assert v.learned > 1.0 and v.learned_sd < 0.04


# events and replanning


def test_a_well_drop_changes_only_what_it_must(ops):
    approve(ops)
    before = {t.id: (t.depart_h, t.tanker_id, t.well_id) for t in ops.world.planned}
    ops.report("well_drop", "biramsar", 0.4)
    p = ops.proposal
    assert p and p["scope"] == "affected" and p["bad"]
    assert {t.id: (t.depart_h, t.tanker_id, t.well_id) for t in ops.world.planned} == before, "nothing moves unasked"
    ops.recommend(p["id"], "approve")
    after = {t.id: (t.depart_h, t.tanker_id, t.well_id) for t in ops.world.planned}
    assert set(before) - set(after) == set(p["bad"]) and all(after[k] == before[k] for k in set(before) & set(after))
    assert not replan.broken(ops.world, ops.closed_since) and ops.world.plan_version == 2
    for row in ops._well_days():
        assert row["used_l"] <= row["limit_l"] + 1


def test_every_kind_of_event_leaves_a_plan_that_works(ops):
    approve(ops)
    trip = firm(ops)[-1]
    for kind, target, value in (("tanker_breakdown", "K1", 0), ("road_closed", "ramgarh", 0), ("demand_rise", "sam", 0.4),
                                ("well_drop", "moolsagar", 0.5), ("delay", trip.id, 90)):
        ops.report(kind, target, value)
        if ops.proposal:
            ops.recommend(ops.proposal["id"], "approve")
        assert not replan.broken(ops.world, ops.closed_since), kind
    versions = [p["version"] for p in ops.plans]
    assert versions == sorted(set(versions)) and len(versions) >= 4


def test_a_rejected_replan_keeps_the_plan_and_says_so(ops):
    approve(ops)
    ops.report("well_drop", "biramsar", 0.3)
    version = ops.world.plan_version
    ops.recommend(ops.proposal["id"], "reject", "wait for the meter")
    assert ops.world.plan_version == version and ops.proposal is None
    assert ops.log[-1]["action"] == "rejected" and ops.log[-1]["note"] == "wait for the meter"


def test_an_event_that_changes_nothing_says_so(ops):
    ops.world.planned = [t for t in ops.world.planned if t.tanker_id != "K8"]
    ops.report("tanker_breakdown", "K8", hours=24)
    assert ops.proposal is None and ops.events[-1]["status"] == "handled" and "nothing moves" in ops.events[-1]["outcome"]


def test_level_two_only_shifts_the_same_load_from_the_same_well_by_an_hour():
    for seed in (1, 2, 3):
        ops = Ops(World(seed=seed))
        ops.approve([t.id for t in ops.world.planned])
        first = {t.id: (t.well_id, t.village_id, t.tanker_id, t.litres, t.depart_h) for t in ops.world.planned}
        ops.tick(24)
        auto = [r for r in ops.log if r["by"] == "console"]
        assert auto and all(r["level"] == "L2" and r["action"] == "shifted" for r in auto)
        for t in ops.world.planned:
            if t.id in first and not replan.started(ops.world, t):
                assert first[t.id][:4] == (t.well_id, t.village_id, t.tanker_id, t.litres)
                assert 60 * (t.depart_h - first[t.id][4]) <= replan.AUTO_SHIFT_MIN + 1e-6


def test_the_console_never_decides_a_payment(ops):
    ops.approve([t.id for t in ops.world.planned if t.depart_h < 45])
    ops.tick(24)
    assert not ops.world.decisions
    for r in ops.recommendations():
        if r["kind"] == "payment":
            assert r["level"] == "L3"
            with pytest.raises(ValueError):
                ops.recommend(r["id"], "approve")


def test_a_reading_that_does_not_fit_waits_for_a_second(ops):
    v = ops.world.villages["kanoi"]
    before = v.level_l
    ops.observe("kanoi", "sensor", 0.05)
    assert v.level_l == before and ops.events[-1]["kind"] == "conflict"
    ops.observe("kanoi", "field", 0.07)
    assert v.level_l < 0.3 * before and ops.events[-1]["status"] == "handled"


def test_a_lone_odd_reading_is_set_aside_when_the_second_disagrees(ops):
    v = ops.world.villages["kanoi"]
    share = v.level_l / v.capacity_l
    ops.observe("kanoi", "sensor", 0.02)
    ops.observe("kanoi", "field", share)
    assert v.level_l == pytest.approx(share * v.capacity_l, rel=0.02) and "set aside" in ops.events[-1]["outcome"]


# recommendations


def test_recommendations_carry_everything_an_engineer_needs(ops):
    rows = ops.recommendations()
    assert rows[0]["village_id"] == "lanela", "the village already below its reserve comes first"
    keys = {"trigger", "state_version", "action", "impact", "constraints", "uncertainty", "alternatives", "status", "owner",
            "level"}
    assert all(keys <= set(r) and r["constraints"] and r["alternatives"] for r in rows)
    assert rows == sorted(rows, key=lambda r: -r["score"])


def test_a_stale_approval_is_refused(ops):
    with pytest.raises(Stale):
        ops.recommend("R-nowhere", "approve")
    with pytest.raises(Stale):
        ops.approve_plan(99)
    with pytest.raises(Stale):
        ops.approve(["T-9999"])


def test_a_no_from_the_village_corrects_the_forecast(ops):
    before = ops.forecast("lanela")["approved"]["unmet_72h_l"]
    ops.answer(ops.world.hero_bill_id, {"arrived": "no", "fill": "little", "confidence": 0.95})
    assert ops.forecast("lanela")["approved"]["unmet_72h_l"] > before
    assert ops.world._status(ops.world._bill(ops.world.hero_bill_id)) == "held"
    assert ops.plans[-1]["why"].startswith("New reading from Lanela")


def test_the_answer_key_never_leaves_the_console(ops):
    approve(ops)
    ops.tick(6)
    text = json.dumps([ops.view(), ops.forecast("lanela"), simulate.run(ops.world, {"tankers_out": 1}, seeds=2)])
    assert "true_l" not in text and "truth" not in text and "no_water" not in text


# simulation


def test_the_same_scenario_gives_the_same_answer_and_leaves_the_district_alone(ops):
    approve(ops)
    before = json.dumps(ops.view())
    setting = {"well_id": "biramsar", "well_left": 0.4, "tankers_out": 2}
    a, b = simulate.run(ops.world, setting, seeds=4), simulate.run(ops.world, setting, seeds=4)
    assert a == b and json.dumps(ops.view()) == before
    assert set(a["plans"]) == set(simulate.PLANS)
    assert a["plans"]["replanned"]["metrics"]["limit_breaks"]["p90"] == 0
    assert a["plans"]["replanned"]["metrics"]["unmet_l"]["mean"] <= a["plans"]["current"]["metrics"]["unmet_l"]["mean"]


def test_a_quiet_scenario_has_nothing_to_replan(ops):
    out = simulate.run(ops.world, {}, seeds=2)
    assert out["stopped"] == 0 and out["changed"] == 0
    assert out["plans"]["current"]["metrics"] == out["plans"]["replanned"]["metrics"]


def test_late_trips_never_overlap(ops):
    ops.approve([t.id for t in ops.world.planned])
    ops.tick(24)
    rows = {}
    for d in ops.done:
        rows.setdefault(d["tanker_id"], []).append((d["start_h"], d["back_h"]))
    assert ops.done
    for spans in rows.values():
        spans.sort()
        assert all(a[1] <= b[0] + 0.02 for a, b in pairwise(spans))
    assert all(d["arrive_h"] > d["depart_h"] > d["start_h"] + FILL_H - 0.02 for d in ops.done)


def test_loads_sent_by_the_console_get_simulated_replies_and_opening_bills_wait_for_the_desk():
    a, b = Ops(World(seed=1)), Ops(World(seed=1))
    waiting = {x.id for x in a.world.bills if a.world._status(x) == "waiting"}
    for o in (a, b):
        o.approve_plan(o.world.plan_version)
        o.tick(24)
    mine = [x for x in a.world.bills if x.id not in a._opening_bills]
    assert mine and sum(bool(x.answers) for x in mine) > len(mine) / 2
    assert all("Simulated" in y.transcript for x in mine for y in x.answers)
    assert all(len(x.answers) + x.missed_calls <= 3 for x in mine)
    assert waiting == {x.id for x in a.world.bills if x.id in a._opening_bills and a.world._status(x) == "waiting"}
    assert [(x.id, a.world._status(x)) for x in a.world.bills] == [(x.id, b.world._status(x)) for x in b.world.bills]
    assert min(v["p"][0] for v in a.view()["villages"].values()) < 0.5
