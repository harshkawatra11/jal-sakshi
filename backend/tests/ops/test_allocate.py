"""The three-day planner: what it must never do, and what it must always say."""
from collections import defaultdict
from itertools import pairwise

import pytest

from app.engine import allocate, tank
from app.engine.allocate import FILL_POINTS, REASONS
from app.engine.plan import DAY_END, DAY_START, FILL_H, UNLOAD_H
from app.engine.roads import CLOSE_AT
from app.engine.types import Route, Tanker, Village, Well


def village(vid, level, cap=30000, people=400):
    return Village(vid, vid.title(), "", 27.0, 70.0, people, 100, cap, level, 1500, true_l=level,
                   local_share=0.7)  # 7,500 litres a day from the tanker


def plan(villages, wells=None, tankers=2, risk=lambda h: 0.0, route=None, now=6.0, sizes=(5000,), **more):
    return allocate.make_plan(
        now_h=now, villages=villages, wells=wells or [Well("w", "Well", 27.0, 70.0, 100000)],
        tankers=[Tanker(f"t{i}", f"RJ99 GA {i:04d}", sizes[i % len(sizes)]) for i in range(tankers)],
        tmax=lambda d: 35.0, risk=risk,
        route=route or (lambda w, v, r=0.0: Route(30, 20, r, [(27.0, 70.0), (27.1, 70.1)])), **more)


def back(t):
    return t.arrive_h + UNLOAD_H + t.route.minutes / 60


@pytest.mark.parametrize("whole", [False, True])
def test_no_well_goes_over_its_limit_and_no_tanker_is_in_two_places(whole):
    wells = [Well("w", "Well", 27.0, 70.0, 15000), Well("x", "Other", 27.0, 70.0, 10000)]
    out = plan([village(f"v{i}", 3000) for i in range(6)], wells=wells, tankers=3, whole=whole)
    drawn, spans, fills = defaultdict(float), defaultdict(list), defaultdict(list)
    assert out.trips
    for t in out.trips:
        start = t.depart_h - FILL_H
        drawn[t.well_id, int(start // 24)] += t.litres
        spans[t.tanker_id].append((start, back(t)))
        fills[t.well_id].append((start, start + FILL_H))
        assert start % 24 >= DAY_START and back(t) % 24 <= DAY_END
    assert all(x <= {"w": 15000, "x": 10000}[w] for (w, _), x in drawn.items())
    for rows in spans.values():
        rows.sort()
        assert all(a[1] <= b[0] + 1e-9 for a, b in pairwise(rows))
    for rows in fills.values():
        assert all(sum(a < e and s < b for a, b in rows) <= FILL_POINTS for s, e in rows)


def test_reserve_comes_before_cost():
    """The village about to run short is served, though it is six times as far as the full one."""
    def route(w, v, r=0.0):
        return Route(180 if v == "far" else 30, 20, r, [(27.0, 70.0), (27.1, 70.1)])

    out = plan([village("far", 2000), village("near", 28000)], route=route, tankers=1,
               wells=[Well("w", "Well", 27.0, 70.0, 5000)])
    assert out.trips[0].village_id == "far"


def test_every_missing_litre_has_a_reason():
    dry = [village("a", 500), village("b", 500)]
    cases = {
        "road": plan(dry, route=lambda w, v, r=0.0: None),
        "well": plan(dry, wells=[Well("w", "Well", 27.0, 70.0, 0)]),
        "time": plan(dry, risk=lambda h: 1.0),
    }
    for code, out in cases.items():
        assert {s["village_id"] for s in out.short} == {"a", "b"}, code
        assert all(s["code"] == code and s["reason"] == REASONS[code] and s["litres"] > 0 for s in out.short), code
        assert set(out.unmet) == {"a", "b"}


def test_a_tanker_off_the_road_gets_no_trips_until_it_is_back():
    out = plan([village("a", 500), village("b", 500)], down={"t0": [(0.0, 30.0)]})
    assert all(t.depart_h - FILL_H >= 30.0 for t in out.trips if t.tanker_id == "t0")
    assert any(t.tanker_id == "t1" for t in out.trips)


def test_mixed_tanker_sizes_carry_their_own_litres():
    out = plan([village(f"v{i}", 500, 40000) for i in range(8)], tankers=4, sizes=(5000, 10000),
               wells=[Well("w", "Well", 27.0, 70.0, 400000)])
    assert {t.litres for t in out.trips} <= {5000, 10000} and len({t.litres for t in out.trips}) == 2
    assert all(t.litres == (10000 if int(t.tanker_id[1]) % 2 else 5000) for t in out.trips)


def test_closed_hours_are_kept_clear():
    def risk(h):
        return 0.9 if 8 <= h % 24 < 13 else 0.1

    out = plan([village("a", 0), village("b", 0)], risk=risk)
    assert out.trips
    for t in out.trips:
        assert all(risk(h) < CLOSE_AT for h in range(int(t.depart_h - FILL_H), int(back(t) - 1e-9) + 1))


def test_the_same_state_gives_the_same_plan():
    villages = [village(f"v{i}", 2000 * i) for i in range(8)]
    a, b = plan(villages), plan(villages)
    assert [(t.id, t.depart_h, t.tanker_id) for t in a.trips] == [(t.id, t.depart_h, t.tanker_id) for t in b.trips]


def test_the_reserve_is_a_day_of_water():
    v = village("a", 0)
    assert allocate.reserve_l(v, 35.0) == pytest.approx(tank.daily_use(v, 35.0))
