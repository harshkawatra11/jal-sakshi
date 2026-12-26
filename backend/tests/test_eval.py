"""eval.json has every number the deck reads."""
import json
from pathlib import Path

import pytest

EVAL = Path(__file__).parent.parent / "data" / "eval.json"
STAGES = ["paper", "road_and_time", "well_meter", "village_call"]
ARMS = ["rota", "storm_rota", "jal_sakshi"]
METRICS = ["village_days_dry", "litres_per_tanker_hour", "rupees_paid_undelivered", "litres_over_limit"]


@pytest.fixture(scope="module")
def data():
    return json.loads(EVAL.read_text(encoding="utf-8"))


@pytest.mark.parametrize("block", ["dust", "checks", "lab", "timing"])
def test_each_block_says_when_and_how(data, block):
    assert data[block]["date"] and data[block]["command"] if block != "dust" else data[block]["date"]


def test_checks_block(data):
    c = data["checks"]
    assert c["seeds"] == list(range(101, 121)) and c["settings"]["trips_per_seed"] == 250
    assert c["old_seeds"]["seeds"] == list(range(1, 21)) and c["old_seeds"]["stages"]["realistic"]
    for setting in ("realistic", "automated", "ideal"):
        assert set(c["honest"][setting]) >= {"held_no", "held_c8", "disputed", "unreached_open", "held_paper"}
        assert list(c["stages"][setting]) == STAGES
        for row in c["stages"][setting].values():
            assert {"recall", "false_hold_share", "recall_by_kind"} <= set(row)
        for second in ("with_second_call", "without_second_call"):
            assert list(c["lying"][setting][second]) == ["0", "10", "20", "30"]


def test_lab_block(data):
    lab = data["lab"]
    assert lab["seeds"] == list(range(101, 121)) and lab["settings"]["days"] == 14
    assert lab["old_seeds"]["seeds"] == list(range(1, 21))
    assert lab["settings"]["call_completion"] == 0.48
    for case in ("realistic", "automated_calls_30", "ideal"):
        for arm in ARMS:
            for metric in METRICS:
                assert {"mean", "p5", "p95"} <= set(lab["cases"][case][arm][metric])


def test_timing_block(data):
    t = data["timing"]
    assert t["plan_p50_s"] <= t["plan_p95_s"] and t["route_p50_ms"] > 0
    assert [row["villages"] for row in t["plan_by_villages"]] == [22, 100, 300]


def test_first_rules_are_kept_for_before_and_after(data):
    first = data["checks_first_rules"]
    assert first["stages"]["realistic"]["village_call"]["false_hold_share"] == 0.3741
    assert first["false_holds_by_cause"]["realistic"]["well_meter_group"] > 0


def test_headline_numbers_match_their_blocks(data):
    h, lab, checks = data["headline"], data["lab"], data["checks"]
    for arm in [*ARMS, "planner_no_calls"]:
        case = "exact_allocator" if arm in ("jal_sakshi", "planner_no_calls") else "realistic"
        assert h["village_days_dry"][arm] == lab["cases"][case][arm]["village_days_dry"]
    assert list(h["recall_by_stage"]) == STAGES
    assert set(h["perfect_paper_recall"]) == {"calls_0.48", "calls_0.30", "ideal"}
    assert h["perfect_paper_recall"]["calls_0.48"] == checks["stages"]["realistic"]["village_call"]["recall_by_kind"][
        "no_water"]
    assert h["honest_held"] and h["engineer_bills_per_day"]["mean"] > 0
