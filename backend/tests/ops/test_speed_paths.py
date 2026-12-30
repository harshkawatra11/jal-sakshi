"""Shortcuts taken for speed must give exactly what the long way gives."""
import gzip
import json
import time
from pathlib import Path

import pytest
from fastapi.testclient import TestClient

from app.api import console, static
from app.api.desk import Desk
from app.engine import simulate
from app.engine.types import public, trip_row
from app.main import create_app

OPENING = Path(__file__).parents[3] / "web" / "src" / "lib" / "captured" / "opening.json"


@pytest.fixture
def client():
    with TestClient(create_app()) as c:
        yield c


@pytest.mark.skipif(not OPENING.exists(), reason="the web app is not beside the service")
def test_the_opening_the_console_paints_is_the_one_the_service_makes():
    """If this fails, run scripts/capture_opening.py from backend/."""
    assert json.loads(OPENING.read_text(encoding="utf-8")) == json.loads(json.dumps(Desk(console=True).view()))


def test_a_trip_row_is_the_public_view_of_a_trip():
    trips = Desk(console=True).world.planned
    assert trips
    as_json = [json.dumps(trip_row(t)) for t in trips]
    assert as_json == [json.dumps(public(t)) for t in trips]


def test_all_forecasts_match_the_single_ones(client):
    s = f"/api/s/{client.post('/api/sessions', json={'console': True}).json()['sid']}"
    both = client.get(f"{s}/forecasts").json()
    assert len(both["villages"]) == 22
    for one in both["villages"]:
        assert one == client.get(f"{s}/villages/{one['village_id']}/forecast").json()


def test_a_test_on_an_untouched_district_is_worked_out_once(client, monkeypatch):
    monkeypatch.setattr(console, "_opening_runs", {})
    calls, real = [], simulate.run
    monkeypatch.setattr(simulate, "run", lambda *a, **k: calls.append(1) or real(*a, **k))

    def run(touch: bool):
        s = f"/api/s/{client.post('/api/sessions', json={'console': True}).json()['sid']}"
        if touch:
            client.post(f"{s}/tick", json={"hours": 1})
        made = client.post(f"{s}/simulations", json={"tankers_out": 2}).json()["runId"]
        for _ in range(200):
            got = client.get(f"{s}/simulations/{made}").json()
            if got["status"] == "done":
                return got["result"]
            time.sleep(0.1)
        raise AssertionError("the simulation did not finish")

    first = run(False)
    assert run(False) == first and len(calls) == 1
    run(True)
    assert len(calls) == 2


def test_the_packed_roads_are_the_same_roads(client):
    assert gzip.decompress(static.roads_packed()) == static.roads_geojson()
    plain = client.get("/api/roads", headers={"accept-encoding": "identity"})
    packed = client.get("/api/roads", headers={"accept-encoding": "gzip"})
    assert packed.headers["content-encoding"] == "gzip" and packed.json() == plain.json()
