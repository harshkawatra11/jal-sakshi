import json
from functools import cache

import pytest

from app.engine import tank
from app.engine.plan import FILL_H
from app.engine.roads import CLOSE_AT, UNPAVED
from app.engine.types import Answer
from app.engine.world import World, warning_hours

EVENING = (24 + 18.0, 24 + 21.0)  # 30 May, 18:00 to 21:00


@cache
def _planned():
    w = World()
    w.make_plan()
    return w.state()


def lanela(w):
    return w.villages["lanela"]


def status(w, bid):
    return w.bill_detail(bid)["status"]


def answer(arrived="yes", fill="half", conf=0.95):
    return Answer(arrived, fill=fill, confidence=conf)


def back_h(trip):
    return trip["arrive_h"] + FILL_H + trip["route"]["minutes"] / 60


def test_same_seed_gives_the_same_public_state():
    a, b = World(seed=3), World(seed=3)
    assert a.state() == b.state()
    a.make_plan()
    b.make_plan()
    assert a.state() == b.state()


def test_the_answer_key_never_leaves():
    w = World()
    w.make_plan()
    text = json.dumps([w.state(), w.bill_detail(w.hero_bill_id), w.ledger_view()], ensure_ascii=False)
    assert "true_l" not in text and "truth" not in text and "no_water" not in text


def test_opening_position():
    w = World()
    s = w.state()
    assert s["now"] == "2026-05-29T17:00" and s["mode"] == "storm" and len(s["villages"]) == 22
    row = next(v for v in s["villages"] if v["id"] == "lanela")
    assert row["people"] == 1049 and row["hours_left"] == pytest.approx(19, abs=0.1)
    statuses = [b["status"] for b in s["bills"]]
    assert (statuses.count("cleared"), statuses.count("waiting"), statuses.count("held")) == (7, 3, 5)
    assert all(b["reg"].startswith("RJ99 ") for b in s["bills"])
    assert all("x" in c for v in s["villages"] for c in v["contacts"]) and len(row["contacts"]) >= 5


def test_the_false_openers_are_held_for_the_right_checks():
    w = World()
    failed = set()
    for b in w.state()["bills"]:
        if b["status"] == "held":
            checks = w.bill_detail(b["id"])["checks"]
            failed |= {c["code"] for c in checks if c["result"] == "fail"}
    assert {"C1", "C2", "C3", "C4"} <= failed


def test_off_road_village_is_held_with_the_distance():
    w = World()
    bill = next(b for b in w.state()["bills"] if b["village_id"] == "nibhiya")
    detail = w.bill_detail(bill["id"])
    c2 = next(c for c in detail["checks"] if c["code"] == "C2")
    assert c2["result"] == "fail" and "1.4 km" in c2["detail"] and detail["status"] == "held"


def test_hero_bill_passes_on_paper_and_waits_for_a_call():
    w = World()
    detail = w.bill_detail(w.hero_bill_id)
    results = {c["code"]: c["result"] for c in detail["checks"]}
    assert [results[f"C{i}"] for i in range(1, 7)] == ["pass"] * 6, detail["checks"]
    assert detail["verdict"] == "call" and detail["bill"]["village_id"] == "lanela"
    assert detail["next_contact"] and detail["another_call"]


def test_no_holds_the_hero_bill_and_the_estimate_drops_at_once():
    w = World()
    before = lanela(w).level_l
    w.record_answer(w.hero_bill_id, answer("no", "little"))
    assert status(w, w.hero_bill_id) == "held" and lanela(w).level_l < before
    assert w.bill_detail(w.hero_bill_id)["another_call"]


def test_yes_pays_the_hero_bill_and_only_then_credits_the_water():
    w = World()
    before = lanela(w).level_l
    w.record_answer(w.hero_bill_id, answer("yes", "unknown"))
    assert status(w, w.hero_bill_id) == "cleared"
    assert lanela(w).level_l == pytest.approx(before + 5000)


def test_an_unverified_bill_leaves_the_estimate_alone():
    w = World()
    before = lanela(w).level_l
    w.record_answer(w.hero_bill_id, answer("yes", "half", conf=0.4))
    w.record_missed(w.hero_bill_id)
    assert lanela(w).level_l == before and status(w, w.hero_bill_id) == "waiting"


def test_second_resident_disagreeing_takes_the_credit_back():
    w = World()
    before = lanela(w).level_l
    w.record_answer(w.hero_bill_id, answer("yes", "unknown"))
    w.record_answer(w.hero_bill_id, answer("no", "unknown"))
    detail = w.bill_detail(w.hero_bill_id)
    assert detail["verdict"] == "call" and "different answers" in detail["why"]
    assert lanela(w).level_l == pytest.approx(before)
    assert len({a["contact"] for a in detail["calls"]}) == 2


def test_no_second_call_after_a_yes_on_any_trip():
    w = World()
    w.make_plan()
    for trip in w.state()["planned"][:30]:
        w.approve(trip["id"])
    w.tick(24)
    w.tick(24)
    waiting = [b["id"] for b in w.state()["bills"] if b["status"] == "waiting"]
    assert len(waiting) > 20
    for bid in waiting:
        w.record_answer(bid, answer("yes", "half"))
    rows = [b for b in w.state()["bills"] if b["id"] in waiting and b["status"] == "cleared"]
    assert rows and not [b for b in rows if b["another_call"]]


def test_three_attempts_each_to_a_new_contact():
    w = World()
    seen = []
    for _ in range(3):
        seen.append(w.next_contact(w.hero_bill_id))
        w.record_missed(w.hero_bill_id)
    assert len(set(seen)) == 3 and w.next_contact(w.hero_bill_id) is None
    detail = w.bill_detail(w.hero_bill_id)
    assert detail["verdict"] == "call" and detail["why"] == "Nobody could be reached in 3 calls. An engineer decides."
    assert detail["missed_calls"] == 3


def test_engineer_decision_overrides_and_is_logged():
    w = World()
    before = lanela(w).level_l
    w.record_answer(w.hero_bill_id, answer("yes", "unknown"))
    w.decide(w.hero_bill_id, "hold", "check the logbook")
    assert status(w, w.hero_bill_id) == "held" and lanela(w).level_l == pytest.approx(before)
    w.decide(w.hero_bill_id, "clear", "seen")
    assert status(w, w.hero_bill_id) == "cleared"
    assert w.ledger_view()["entries"][-1]["kind"] in ("decide", "verdict")
    with pytest.raises(ValueError):
        w.decide(w.hero_bill_id, "burn", "")
    with pytest.raises(KeyError):
        w.bill_detail("B-999")


def test_ledger_holds_and_a_tampered_copy_breaks():
    w = World()
    assert w.ledger_view()["first_break"] is None
    view = w.tampered_view(2)
    assert view["first_break"] == 2 and w.ledger_view()["first_break"] is None
    with pytest.raises(IndexError):
        w.tampered_view(10_000)


def test_approved_trips_run_and_file_bills_without_crediting():
    w = World()
    w.make_plan()
    trip = min(w.state()["planned"], key=lambda t: back_h(t))
    w.approve(trip["id"])
    vid, bills = trip["village_id"], len(w.state()["bills"])
    village = w.villages[vid]
    estimate, truth = village.level_l, village.true_l
    hours = int(back_h(trip) - w.now_h) + 1
    heat = w.tmax(int(w.now_h // 24))
    w.tick(hours)
    s = w.state()
    assert len(s["bills"]) == bills + 1 and s["bills"][-1]["status"] == "waiting"
    assert village.level_l <= estimate
    assert village.true_l > truth - tank.daily_use(village, heat + 5) * hours / 24
    with pytest.raises(KeyError):
        w.approve("T-999")
    with pytest.raises(ValueError):
        w.tick(0)


def test_replanning_keeps_approved_trips_and_well_limits():
    w = World()
    w.make_plan()
    first = w.state()["planned"][0]
    w.approve(first["id"])
    w.make_plan()
    s = w.state()
    assert next(t for t in s["planned"] if t["id"] == first["id"])["approved"]
    used = {}
    for t in s["planned"]:
        key = (t["well_id"], int((t["depart_h"] - FILL_H) // 24))
        used[key] = used.get(key, 0) + t["litres"]
    for well in s["wells"]:
        for (wid, day), litres in used.items():
            if wid == well["id"]:
                assert litres + w.meter.get((wid, day), 0) <= well["safe_l_day"]


def unpaved(w, trip):
    g = w.geo
    nodes = {(u, v) for u, edges in g.roads.adj.items() for v, _, cls, _ in edges if cls in UNPAVED}
    points = {p for u, v in nodes for p in (g.roads.nodes[u], g.roads.nodes[v])}
    return any(tuple(p) in points for p in trip["route"]["path"])


def overlaps(trip, window):
    start = trip["depart_h"] - FILL_H
    return start < window[1] and back_h(trip) > window[0]


def test_a_marked_warning_moves_trips_out_of_the_window():
    calm = _planned()
    w = World()
    w.make_plan()
    w.add_warning(*EVENING)
    s = w.state()
    assert s["warnings"] == [{"from_h": EVENING[0], "to_h": EVENING[1]}]
    assert [t for t in calm["planned"] if overlaps(t, EVENING)], "the plan had nothing to move"
    assert not [t for t in s["planned"] if overlaps(t, EVENING) and unpaved(w, t)]
    assert [(t["village_id"], t["depart_h"]) for t in s["planned"]] != [
        (t["village_id"], t["depart_h"]) for t in calm["planned"]
    ]
    assert all(w.risk_at(h) == 1.0 for h in warning_hours(*EVENING))
    assert w.risk_at(EVENING[0] - 1) < 1.0
    w.clear_warnings()
    assert w.state()["warnings"] == []
    with pytest.raises(ValueError):
        w.add_warning(20, 20)


def test_approved_trips_inside_a_new_warning_are_flagged_not_moved():
    w = World()
    w.make_plan()
    trip = next(t for t in w.state()["planned"] if overlaps(t, EVENING))
    w.approve(trip["id"])
    w.add_warning(*EVENING)
    kept = next(t for t in w.state()["planned"] if t["id"] == trip["id"])
    assert kept["depart_h"] == trip["depart_h"] and "storm warning you marked" in kept["flag"]


def test_reasons_never_state_a_storm_as_fact():
    w = World()
    w.make_plan()
    w.add_warning(*EVENING)
    s = w.state()
    for row in s["planned"] + s["waiting"]:
        text = row["reason"].replace("the storm warning you marked", "").replace("the windy hours in the model", "")
        assert "storm" not in text and "gust" not in text, row["reason"]


def test_a_well_without_power_gets_no_new_trips():
    w = World()
    w.make_plan()
    w.set_well_power("biramsar", False)
    s = w.state()
    assert not [t for t in s["planned"] if t["well_id"] == "biramsar"]
    assert next(x for x in s["wells"] if x["id"] == "biramsar")["power"] is False
    with pytest.raises(KeyError):
        w.set_well_power("nowhere", False)


def test_closed_hours_block_and_version_rises():
    w = World()
    v = w.version
    w.make_plan()
    assert w.version > v
    for t in w.state()["planned"]:
        hours = warning_hours(t["depart_h"] - FILL_H, back_h(t) - 1e-6)
        assert all(w.risk_at(h) < CLOSE_AT for h in hours)


def test_live_mode_falls_back_with_a_notice():
    def broken(url):
        raise OSError("offline")

    s = World(mode="live", fetch=broken).state()
    assert s["mode"] == "storm" and s["notice"]
    with pytest.raises(ValueError):
        World(mode="nonsense")


def test_live_mode_uses_the_fetched_forecast():
    from datetime import datetime, timedelta

    start = datetime.now().replace(hour=0, minute=0, second=0, microsecond=0) - timedelta(days=61)
    times = [(start + timedelta(hours=i)).strftime("%Y-%m-%dT%H:%M") for i in range(24 * 64)]

    def fake(url):
        flat = {"wind_gusts_10m": 20, "wind_direction_10m": 200, "temperature_2m": 30, "precipitation": 0,
                "soil_moisture_0_to_7cm": 0.1, "dust": 100}
        return {"hourly": {"time": times} | {k: [v] * len(times) for k, v in flat.items()}}

    s = World(mode="live", fetch=fake).state()
    assert s["mode"] == "live" and s["notice"] == "" and len(s["risk_by_hour"]) == 48


def test_storm_window_reports_the_next_closed_run():
    w = World()
    w.add_warning(*EVENING)
    window = w.storm_window()
    assert window and window["from_h"] < window["to_h"] and window["source"]


def test_a_bill_cleared_by_hand_counts_as_water_with_more_doubt():
    w = World()
    bid = w.hero_bill_id
    for _ in range(3):
        w.record_missed(bid)
    v = lanela(w)
    level, sd = v.level_l, v.level_sd
    w.decide(bid, "clear", "driver showed the filling slip")
    assert v.level_l == pytest.approx(min(v.capacity_l, level + 5000))
    doubtful = v.level_sd
    assert doubtful > sd
    w.decide(bid, "hold")
    assert v.level_l == pytest.approx(level)
    w.decide(bid, "clear")
    assert v.level_sd == doubtful  # changing one's mind does not pile up doubt


def test_clearing_a_bill_the_village_confirmed_adds_nothing_twice():
    w = World()
    bid = w.hero_bill_id
    w.record_answer(bid, answer("yes"))
    level, sd = lanela(w).level_l, lanela(w).level_sd
    w.decide(bid, "clear")
    assert (lanela(w).level_l, lanela(w).level_sd) == (level, sd)
