"""The console endpoints over HTTP."""
import time

import pytest
from fastapi.testclient import TestClient

from app.main import create_app


@pytest.fixture(scope="module")
def client():
    with TestClient(create_app()) as c:
        yield c


@pytest.fixture
def made(client):
    out = client.post("/api/sessions", json={"console": True}).json()
    return f"/api/s/{out['sid']}", out["state"]


def test_a_console_session_opens_with_a_plan_and_recommendations(made):
    _, state = made
    ops = state["ops"]
    assert ops["plan"]["version"] == 1 and state["planned"] and ops["recs"][0]["village_id"] == "lanela"
    assert all(t["path"] in state["paths"] and "path" not in t["route"] for t in state["planned"])
    assert set(ops["villages"]) == {v["id"] for v in state["villages"]}


def test_the_first_release_still_works(client):
    out = client.post("/api/sessions", json={}).json()
    assert "ops" not in out["state"] and out["state"]["planned"] == []
    assert client.get(f"/api/s/{out['sid']}/operations/exceptions").status_code == 409


def test_the_demo_path(client, made):
    s, state = made
    post = lambda path, body=None: client.post(s + path, json=body or {})
    assert client.get(f"{s}/villages/lanela/forecast").json()["approved"]["unmet_72h_l"] > 0
    ids = [r["id"] for r in state["ops"]["recs"] if r["kind"] == "dispatch"][:5]
    for rec in ids:
        assert post(f"/recommendations/{rec}", {"action": "approve"}).status_code == 200
    out = post("/operations/events", {"kind": "well_drop", "target": "biramsar", "value": 0.4}).json()
    p = out["ops"]["proposal"]
    assert p["changes"] and p["after"]["unmet_72h_l"] <= p["before"]["unmet_72h_l"]
    assert client.get(f"{s}/operations/exceptions").json()["trips"]
    done = post(f"/recommendations/{p['id']}", {"action": "approve"}).json()
    assert done["ops"]["plan"]["version"] == p["version"] and done["ops"]["proposal"] is None
    assert client.get(f"{s}/plans/{p['version']}").json()["changes"]
    assert not client.get(f"{s}/operations/exceptions").json()["trips"]


def test_a_simulation_runs_in_the_background(client, made):
    s, _ = made
    run = client.post(f"{s}/simulations", json={"tankers_out": 2}).json()
    assert run["status"] == "queued"
    for _ in range(200):
        got = client.get(f"{s}/simulations/{run['runId']}").json()
        if got["status"] in ("done", "failed"):
            break
        time.sleep(0.1)
    assert got["status"] == "done" and got["result"]["seeds"] == 20


def test_plans_can_be_approved_or_rejected_whole(client, made):
    s, state = made
    v = state["ops"]["plan"]["version"]
    assert client.post(f"{s}/plans/{v + 5}/approve").status_code == 409
    out = client.post(f"{s}/plans/{v}/reject", json={"note": "no"}).json()
    assert out["planned"] == []
    out = client.post(f"{s}/plans/generate").json()
    out = client.post(f"{s}/plans/{out['ops']['plan']['version']}/approve").json()
    assert all(t["approved"] for t in out["planned"])


@pytest.mark.parametrize(("path", "body", "status"), [
    ("/operations/events", {"kind": "well_drop", "target": "nowhere", "value": 0.5}, 404),
    ("/operations/events", {"kind": "alien", "target": "K1"}, 422),
    ("/observations", {"village_id": "lanela", "source": "sensor", "share": 4}, 422),
    ("/observations", {"village_id": "atlantis", "source": "sensor", "share": 0.4}, 404),
    ("/recommendations/R-none", {"action": "approve"}, 409),
    ("/operations/events/E-99/resolve", {}, 404),
    ("/simulations", {"well_id": "nowhere", "well_left": 0.5}, 404),
])
def test_wrong_requests_are_refused_in_plain_words(client, made, path, body, status):
    out = client.post(made[0] + path, json=body)
    assert out.status_code == status and out.json()["message"]


def test_the_stream_names_the_version(client, made):
    with client.stream("GET", f"{made[0]}/stream") as reply:
        assert reply.headers["content-type"].startswith("text/event-stream")
        for line in reply.iter_lines():
            if line.startswith("data:"):
                assert '"version"' in line
                break
