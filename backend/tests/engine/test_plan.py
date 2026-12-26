import json
import time
from itertools import pairwise
from pathlib import Path

import numpy as np

from app.engine.plan import FILL_H, allocate, make_plan
from app.engine.roads import CLOSE_AT
from app.engine.types import Route, Tanker, Village, Well

DATA = Path(__file__).parents[2] / "data"


def village(vid, level):
    return Village(vid, vid.title(), "", 27.0, 70.0, 100, 100, 30000, level, 2000, true_l=level)


def short_route(well, vill, risk=0.0):
    return Route(30, 20, risk, [(27.0, 70.0), (27.1, 70.1)])


def plan(villages, wells=None, tankers=1, risk=lambda h: 0.0, route=short_route, now=6.0, **kw):
    return make_plan(
        now_h=now,
        villages=villages,
        wells=wells or [Well("w", "Well", 27.0, 70.0, 100000)],
        tankers=[Tanker(f"t{i}", f"RJ99 GA {i:04d}", 5000) for i in range(tankers)],
        tmax=lambda day: 35.0,
        risk=risk,
        route=route,
        **kw,
    )


def test_safe_limit_is_never_exceeded():
    trips, unmet = allocate([40000, 40000], [15000, 10000], [[60, 60], [60, 60]], 5000, 7200, [3, 3])
    assert (trips.sum(axis=1) * 5000 <= np.array([15000, 10000])).all()
    assert unmet.sum() == 80000 - trips.sum() * 5000


def test_no_supply_leaves_all_need_unmet():
    trips, unmet = allocate([9000], [0], [[60]], 5000, 7200, [3])
    assert trips.sum() == 0 and unmet[0] == 9000


def test_closed_road_gives_no_trips():
    trips, unmet = allocate([9000], [50000], [[np.inf]], 5000, 7200, [3])
    assert trips.sum() == 0 and unmet[0] == 9000
    out = plan([village("a", 0)], route=lambda w, v, risk=0.0: None)
    assert out.trips == [] and out.unmet["a"] > 0


def test_urgent_village_goes_first_when_one_trip_is_possible():
    wells = [Well("w", "Well", 27.0, 70.0, 5000)]
    out = plan([village("calm", 12000), village("urgent", 500)], wells=wells, now=17.0)
    assert out.trips[0].village_id == "urgent"


def test_a_well_without_power_fills_nothing():
    wells = [Well("w", "Well", 27.0, 70.0, 100000, power=False)]
    out = plan([village("a", 0)], wells=wells)
    assert out.trips == [] and out.unmet["a"] > 0


def test_trips_stay_out_of_closed_hours_and_working_day():
    def risk(h):
        return 0.9 if 8 <= h % 24 < 13 else 0.1

    out = plan([village("a", 0), village("b", 0)], risk=risk, tankers=2, now=5.0)
    assert out.trips
    for t in out.trips:
        start, back = t.depart_h - FILL_H, t.arrive_h + FILL_H + t.route.minutes / 60
        assert all(risk(h) < CLOSE_AT for h in range(int(start), int(back - 1e-9) + 1))
        assert 5 <= start % 24 and (back % 24) <= 20


def test_one_tanker_is_never_in_two_places():
    out = plan([village("a", 0), village("b", 0), village("c", 0)], tankers=1)
    spans = sorted((t.depart_h - FILL_H, t.arrive_h + FILL_H + t.route.minutes / 60) for t in out.trips)
    assert all(a[1] <= b[0] + 1e-9 for a, b in pairwise(spans))


def test_closed_hours_are_named_for_what_they_are():
    modelled = plan([village("a", 0)], risk=lambda h: 1.0)
    assert modelled.trips == [] and "the windy hours in the model" in modelled.waiting[0]["reason"]
    marked = plan([village("a", 0)], risk=lambda h: 1.0, warned=lambda h: True)
    assert "the storm warning you marked" in marked.waiting[0]["reason"]


def test_reason_names_hours_well_and_limit():
    out = plan([village("lanela", 5000)])
    assert "Lanela has" in out.trips[0].reason and "under its limit" in out.trips[0].reason


def test_full_plan_for_22_villages_is_quick():
    from app.engine.geo import geo

    g = geo()
    places = json.loads((DATA / "places.json").read_text(encoding="utf-8"))
    villages = [village(v["id"], 1000 * (i % 9)) for i, v in enumerate(places["villages"])]
    wells = [Well(w["id"], w["name"], w["lat"], w["lon"], 90000) for w in places["wells"]]
    start = time.perf_counter()
    out = plan(villages, wells=wells, tankers=8, route=g.route, now=5.0)
    assert time.perf_counter() - start < 3 and len(out.trips) > 10
