"""One pass and one fail for each of the eight checks, the verdict table and the call rules."""
import pytest

from app.engine.checks import HARD, run_checks, verdict
from app.engine.types import Answer, Bill, Check, Route, Village


class FakeWorld:
    def __init__(self, gap=50, route=True, risk=0.1, metered=5000, heard=17.0, warned=False, tank=12000):
        self.tank = tank
        self.gap, self.has_route, self.risk, self.meter, self.heard = gap, route, risk, metered, heard
        self.marked = warned

    def village(self, vid):
        return Village(vid, "Lanela", "", 27.0, 70.0, 1000, 500, self.tank, 9000, 1000, true_l=9000)

    def well_name(self, wid):
        return "Baramsar"

    def road_gap_m(self, vid):
        return self.gap

    def route(self, well, vill, risk=0.0):
        return Route(30, 23, 0, [(27.0, 70.0)]) if self.has_route else None

    def risk_at(self, hour):
        return self.risk

    def warned(self, hour):
        return self.marked

    def metered_l(self, well, day):
        return self.meter

    def heard_h(self, bill, i):
        return self.heard


def bill(bid="B-01", answers=(), start=8.0, end=10.0, **kw):
    fields = {"reg": "RJ99 GA 0001", "vehicle_class": "tanker", "well_id": "w", "village_id": "lanela"}
    fields |= {"litres": 5000, "rupees": 2000} | kw
    answers = list(answers)
    return Bill(bid, start_h=start, end_h=end, answers=answers, answer=answers[-1] if answers else None, **fields)


def yes(contact="a", fill="half", conf=0.95):
    return Answer("yes", fill=fill, confidence=conf, contact=contact)


def no(contact="a", conf=0.95):
    return Answer("no", confidence=conf, contact=contact)


def results(b, world=None, others=()):
    checks = run_checks(b, [b, *others], world or FakeWorld())
    return {c.code: c for c in checks}, verdict(checks)


def test_eight_checks_in_order():
    checks = run_checks(bill(), [bill()], FakeWorld())
    assert [c.code for c in checks] == [f"C{i}" for i in range(1, 9)]
    assert all(c.detail.endswith(".") for c in checks)


def test_clean_confirmed_trip_is_paid():
    by, (v, _) = results(bill(answers=[yes()]))
    assert {c.result for c in by.values()} == {"pass"} and v == "pay"


def test_c1_vehicle_that_is_not_a_tanker():
    by, (v, why) = results(bill(vehicle_class="motorcycle", answers=[yes()]))
    assert by["C1"].result == "fail" and v == "hold" and "motorcycle" in why


def test_c2_no_route_and_far_from_road():
    assert results(bill(), FakeWorld(route=False))[0]["C2"].result == "fail"
    by, (v, _) = results(bill(), FakeWorld(gap=1420))
    assert by["C2"].result == "fail" and "nearest mapped road is 1.4 km away" in by["C2"].detail.lower() and v == "hold"


def test_c3_trip_shorter_than_the_road_allows():
    by, (v, _) = results(bill(start=8.0, end=8.4))
    assert by["C3"].result == "fail" and "110 minutes" in by["C3"].detail and v == "hold"
    assert results(bill(start=8.0, end=9.5))[0]["C3"].result == "pass"  # 90 of 110 minutes is within 0.8
    assert results(bill(), FakeWorld(route=False))[0]["C3"].result == "unknown"


def test_c4_same_registration_on_overlapping_trips():
    other = bill("B-02", start=9.0, end=11.0)
    by, _ = results(bill(), others=[other])
    assert by["C4"].result == "fail" and "B-02" in by["C4"].detail
    assert results(bill(), others=[bill("B-03", start=10.0, end=12.0)])[0]["C4"].result == "pass"


def test_c5_is_a_group_check_and_ignores_trips_already_failing_on_paper():
    second = bill("B-02", start=12.0, end=14.0)
    by, _ = results(bill(), FakeWorld(metered=5000), others=[second])
    assert by["C5"].result == "fail" and "does not match" in by["C5"].detail
    moto = bill("B-03", start=12.0, end=14.0, reg="RJ99 SM 0009", vehicle_class="motorcycle")
    assert results(bill(), FakeWorld(metered=5000), others=[moto])[0]["C5"].result == "pass"
    assert results(bill(), FakeWorld(metered=None))[0]["C5"].result == "unknown"


def test_c6_trip_claimed_during_a_closed_window():
    by, (v, _) = results(bill(), FakeWorld(risk=0.8))
    assert by["C6"].result == "fail" and v == "hold" and "windy hours in the model" in by["C6"].detail
    marked = results(bill(), FakeWorld(risk=1.0, warned=True))[0]["C6"]
    assert "storm warning you marked" in marked.detail
    assert results(bill(), FakeWorld(risk=None))[0]["C6"].result == "unknown"


def test_c7_no_answer_or_a_mumbled_one_means_call():
    for b in (bill(), bill(answers=[yes(conf=0.5)]), bill(answers=[no(conf=0.5)])):
        by, (v, _) = results(b)
        assert by["C7"].result == "unknown" and v == "call"


def test_c7_one_no_holds_and_a_later_yes_reopens_it():
    assert results(bill(answers=[no("a")]))[1][0] == "hold"
    assert results(bill(answers=[no("a"), no("b")]))[1][0] == "hold"
    v, why = results(bill(answers=[no("a"), yes("b")]))[1]
    assert v == "call" and "two residents gave different answers" in why.lower()


def test_three_missed_calls_never_hold():
    b = bill()
    b.missed_calls = 3
    v, why = results(b)[1]
    assert v == "call" and why == "Nobody could be reached in 3 calls. An engineer decides."


@pytest.mark.parametrize("code", sorted(HARD))
def test_paper_failure_holds_whatever_residents_say(code):
    checks = [Check(f"C{i}", "x", "fail" if f"C{i}" == code else "pass", code) for i in range(1, 9)]
    assert verdict(checks) == ("hold", code)


def test_c8_little_soon_after_a_load_that_is_a_big_part_of_the_tank():
    by, (v, _) = results(bill(answers=[yes(fill="little")]), FakeWorld(heard=12.0))
    assert by["C8"].result == "fail" and v == "hold"
    assert results(bill(answers=[yes(fill="little")]), FakeWorld(heard=20.0))[0]["C8"].result == "pass"
    assert results(bill())[0]["C8"].result == "unknown"
    assert results(bill(answers=[yes(fill="little")]), FakeWorld(heard=12.0, tank=12500))[1][0] == "hold"


def test_c8_cannot_settle_anything_on_a_large_tank():
    by, (v, _) = results(bill(answers=[yes(fill="little")]), FakeWorld(heard=12.0, tank=38000))
    assert by["C8"].result == "unknown" and v == "pay"
    assert by["C8"].detail == "One load is 13 percent of this tank, so the level cannot settle it."


def test_c5_never_holds_a_bill_by_itself():
    short = FakeWorld(metered=1000)
    by, (v, _) = results(bill(answers=[yes()]), short)
    assert by["C5"].result == "fail" and v == "pay"
    assert "does not match" in by["C5"].detail and "the village answer decides this trip" in by["C5"].detail
    assert results(bill(), short)[1][0] == "call"
    missed = bill()
    missed.missed_calls = 3
    assert results(missed, short)[1][0] == "call"
    assert results(bill(answers=[no()]), short)[1][0] == "hold"


def test_no_accusing_words():
    bad = bill(vehicle_class="car", answers=[no()], start=8.0, end=8.2)
    text = " ".join(c.detail + c.label for c in run_checks(bad, [bad], FakeWorld(risk=0.9, gap=2000, metered=0)))
    assert not any(w in text.lower() for w in ("fraud", "thief", "guilty", "fake", "theog"))
