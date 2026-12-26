import io
import json
import wave

import httpx
import pytest
from fastapi.testclient import TestClient

from app.api import desk as desk_module
from app.main import create_app
from app.voice.sarvam import Sarvam


def wav(seconds=1.0, rate=16000) -> bytes:
    out = io.BytesIO()
    with wave.open(out, "wb") as w:
        w.setnchannels(1)
        w.setsampwidth(2)
        w.setframerate(rate)
        w.writeframes(b"\0\0" * int(seconds * rate))
    return out.getvalue()


class FakeSarvam:
    """Hears "नहीं आया" and is sure of the first matching option."""

    def __init__(self):
        self.calls = []

    def __call__(self, request: httpx.Request) -> httpx.Response:
        path = request.url.path
        self.calls.append(path)
        if path == "/speech-to-text":
            return httpx.Response(200, json={"transcript": "नहीं आया"})
        questions = json.loads(request.content)["questions"]
        answers = {}
        for name, q in questions.items():
            pick = "no" if "no" in q["criteria"] else "little"
            answers[name] = {"choice": pick, "confidence": 0.98, "probabilities": {pick: 0.98}}
        return httpx.Response(200, json={"answers": answers})


def make(voice=None, **kw) -> TestClient:
    return TestClient(create_app(voice=voice or Sarvam(api_key=""), origins=["https://web.test"], **kw))


@pytest.fixture
def api():
    return make()


def opened(api):
    made = api.post("/api/sessions", json={"mode": "storm"}).json()
    return f"/api/s/{made['sid']}", made["state"]


def lanela_bill(state):
    return next(b for b in state["bills"] if b["village_id"] == "lanela" and b["status"] == "waiting")


def level(state, vid="lanela"):
    return next(v for v in state["villages"] if v["id"] == vid)["level_l"]


def press(api, base, call_id, *keys):
    for key in keys:
        reply = api.post(f"{base}/calls/{call_id}/say", json={"key": key})
        assert reply.status_code == 200, reply.text
    return reply.json()


def test_health_and_static(api):
    assert api.get("/api/health").json() == {"ok": True, "voice": False, "sessions": 0}
    roads = api.get("/api/roads")
    lon, lat = roads.json()["features"][0]["geometry"]["coordinates"][0]
    assert 69 < lon < 72 and 26 < lat < 28 and "max-age" in roads.headers["cache-control"]
    method = api.get("/api/method").json()
    assert "dust" in method["results"] and any(a["value"] == 55 for a in method["assumptions"])


def test_polling_only_sends_what_changed(api):
    base, state = opened(api)
    assert api.get(base, params={"since": state["version"]}).json() == {"version": state["version"], "changed": False}
    after = api.post(f"{base}/tick", json={"hours": 1}).json()
    assert after["version"] > state["version"] and after["now"] == "2026-05-29T18:00"
    assert api.get(base, params={"since": state["version"]}).json()["now"] == after["now"]


def test_plan_approve_warn_and_power(api):
    base, _ = opened(api)
    state = api.post(f"{base}/plan").json()
    assert state["planned"]
    trip = state["planned"][0]["id"]
    state = api.post(f"{base}/plan/{trip}/approve").json()
    assert next(t for t in state["planned"] if t["id"] == trip)["approved"]
    state = api.post(f"{base}/warnings", json={"from_h": 42, "to_h": 45}).json()
    assert state["warnings"] == [{"from_h": 42, "to_h": 45}]
    assert api.delete(f"{base}/warnings").json()["warnings"] == []
    well = state["wells"][0]["id"]
    state = api.post(f"{base}/wells/{well}/power", json={"on": False}).json()
    assert state["wells"][0]["power"] is False


def test_a_call_by_keys_holds_the_bill_and_lowers_the_level(api):
    """The hero moment, with no microphone, no key and no network."""
    base, state = opened(api)
    bill = lanela_bill(state)
    made = api.post(f"{base}/calls", json={"billId": bill["id"]}).json()
    assert made["url"] == f"/call/{base.rsplit('/', 1)[1]}/{made['callId']}"
    first = api.get(f"{base}/calls/{made['callId']}").json()
    assert first["step"] == "arrived" and first["audio"] == "/voice/arrived.wav" and first["village"] == "Lanela"
    last = press(api, base, made["callId"], "2", "3", "1")
    assert last["done"] and last["answer"]["arrived"] == "no" and last["answer"]["fill"] == "little"
    after = api.get(base).json()
    assert next(b for b in after["bills"] if b["id"] == bill["id"])["status"] == "held"
    assert level(after) < level(state)
    detail = api.get(f"{base}/bills/{bill['id']}").json()
    assert len(detail["checks"]) == 8 and detail["verdict"] == "hold"
    lines = detail["calls"][0]["lines"]
    assert [x["who"] for x in lines] == ["system", "resident"] * 3 and lines[1]["en"] == "the tanker did not come"
    # a finished call answers again without being recorded twice
    press(api, base, made["callId"], "1")
    assert len(api.get(f"{base}/bills/{bill['id']}").json()["calls"]) == 1


def test_a_spoken_no_uses_the_voice_service():
    fake = FakeSarvam()
    api = make(Sarvam(api_key="test", transport=httpx.MockTransport(fake)))
    base, state = opened(api)
    call_id = api.post(f"{base}/calls", json={"billId": lanela_bill(state)["id"]}).json()["callId"]
    out = api.post(f"{base}/calls/{call_id}/say", files={"audio": ("a.wav", wav(), "audio/wav")}).json()
    assert out["step"] == "fill" and out["heard"] == "नहीं आया"
    assert fake.calls == ["/speech-to-text", "/v2/systemone"]


def test_voice_limits_fall_back_to_keys(monkeypatch):
    fake = FakeSarvam()
    api = make(Sarvam(api_key="test", transport=httpx.MockTransport(fake)), daily_max=0)
    base, state = opened(api)
    call_id = api.post(f"{base}/calls", json={"billId": lanela_bill(state)["id"]}).json()["callId"]
    out = api.post(f"{base}/calls/{call_id}/say", files={"audio": ("a.wav", wav(), "audio/wav")}).json()
    assert out["keypad"] and out["step"] == "arrived" and fake.calls == []
    assert press(api, base, call_id, "2")["step"] == "fill"


def test_session_voice_limit():
    budget, desk = desk_module.VoiceBudget(1000), type("D", (), {"turns": 0})()
    assert [budget.take(desk) for _ in range(31)] == [True] * 30 + [False]


def test_the_same_open_call_is_returned_and_an_old_one_starts_again(api, monkeypatch):
    base, state = opened(api)
    body = {"billId": lanela_bill(state)["id"]}
    first = api.post(f"{base}/calls", json=body).json()["callId"]
    press(api, base, first, "2")
    assert api.post(f"{base}/calls", json=body).json()["callId"] == first
    assert api.get(f"{base}/calls/{first}").json()["step"] == "fill"
    monkeypatch.setattr(desk_module, "STALE_CALL_S", -1)
    assert api.post(f"{base}/calls", json=body).json()["callId"] == first
    assert api.get(f"{base}/calls/{first}").json()["step"] == "arrived"


def test_missed_calls_never_hold_and_stop_at_three(api):
    base, state = opened(api)
    bill = lanela_bill(state)["id"]
    for _ in range(3):
        state = api.post(f"{base}/bills/{bill}/missed").json()
        assert next(b for b in state["bills"] if b["id"] == bill)["status"] == "waiting"
    assert api.post(f"{base}/bills/{bill}/missed").status_code == 409
    refused = api.post(f"{base}/calls", json={"billId": bill})
    assert refused.status_code == 409 and refused.json()["error"] == "no_contact_left"
    state = api.post(f"{base}/bills/{bill}/decide", json={"action": "clear", "note": "slip seen"}).json()
    assert next(b for b in state["bills"] if b["id"] == bill)["status"] == "cleared"


def test_ledger_breaks_only_in_the_copy(api):
    base, _ = opened(api)
    assert api.get(f"{base}/ledger").json()["first_break"] is None
    assert api.post(f"{base}/ledger/tamper", json={"index": 3}).json()["first_break"] == 3
    assert api.get(f"{base}/ledger").json()["first_break"] is None
    assert api.post(f"{base}/ledger/tamper", json={"index": 9999}).status_code == 404


def test_refusals_are_plain(api):
    gone = api.get("/api/s/nope")
    assert gone.status_code == 404 and gone.json()["error"] == "session"
    base, state = opened(api)
    for reply, status in [
        (api.get(f"{base}/bills/B-999"), 404),
        (api.post(f"{base}/bills/B-999/decide", json={"action": "clear"}), 404),
        (api.post(f"{base}/plan/T-999/approve"), 404),
        (api.post(f"{base}/wells/none/power", json={"on": True}), 404),
        (api.get(f"{base}/calls/none"), 404),
        (api.post(f"{base}/calls", json={"billId": "B-999"}), 404),
        (api.post(f"{base}/tick", json={"hours": 99}), 422),
        (api.post(f"{base}/warnings", json={"from_h": 5, "to_h": 5}), 400),
    ]:
        assert reply.status_code == status, reply.text
        assert set(reply.json()) == {"error", "message"}
    call_id = api.post(f"{base}/calls", json={"billId": lanela_bill(state)["id"]}).json()["callId"]
    url = f"{base}/calls/{call_id}/say"
    assert api.post(url, json={"key": "9"}).status_code == 400
    assert api.post(url, content=b"{").status_code == 400
    assert api.post(url, files={"audio": ("a.wav", b"not a wav", "audio/wav")}).status_code == 400
    assert api.post(url, files={"audio": ("a.wav", wav(26, 8000), "audio/wav")}).status_code == 413
    assert api.post(url, files={"audio": ("a.wav", b"0" * 1_200_000, "audio/wav")}).status_code == 413


def test_only_our_site_may_call(api):
    ok = api.get("/api/health", headers={"origin": "https://web.test"})
    assert ok.headers["access-control-allow-origin"] == "https://web.test"
    assert "access-control-allow-origin" not in api.get("/api/health", headers={"origin": "https://other.test"}).headers


def test_the_answer_key_never_leaves(api):
    base, state = opened(api)
    api.post(f"{base}/plan")
    texts = [api.get(base).text, api.get(f"{base}/ledger").text]
    texts += [api.get(f"{base}/bills/{b['id']}").text for b in state["bills"]]
    assert not any(word in text for text in texts for word in ("true_l", "truth", "no_water"))


def test_approving_a_day_is_all_or_nothing(api):
    base, _ = opened(api)
    ids = [t["id"] for t in api.post(f"{base}/plan").json()["planned"]][:5]
    refused = api.post(f"{base}/plan/approve", json={"tripIds": [*ids, "T-999"]})
    assert refused.status_code == 409
    assert not any(t["approved"] for t in api.get(base).json()["planned"])
    state = api.post(f"{base}/plan/approve", json={"tripIds": ids}).json()
    assert sum(t["approved"] for t in state["planned"]) == 5


def test_the_assistant_answers_without_a_key_and_changes_nothing(api):
    base, state = opened(api)
    out = api.post(f"{base}/ask", json={"text": "How much water is left in Lanela?"}).json()
    assert "19 hours" in out["answer"] and out["audio"] is None and out["facts"]
    out = api.post(f"{base}/ask", json={"text": f"clear bill {lanela_bill(state)['id']}"}).json()
    assert "engineer must press" in out["answer"]
    assert api.get(base).json()["version"] == state["version"]
    assert api.post(f"{base}/ask", json={"key": "1"}).status_code == 400


def test_lab_runs_three_arms_and_repeats(api):
    body = {"heat": 1, "tankers": 8, "storm_days": 2, "false_rate": 0.1, "seed": 7}
    first = api.post("/api/lab", json=body)
    assert first.status_code == 200
    out = first.json()
    assert set(out["arms"]) == {"rota", "storm_rota", "jal_sakshi"}
    assert all(len(arm["days"]) == 14 for arm in out["arms"].values())
    assert len(out["storm_days_at"]) == 2
    assert api.post("/api/lab", json=body).json() == out


@pytest.mark.parametrize("change", [{"tankers": 3}, {"heat": 6}, {"storm_days": 6}, {"false_rate": 0.5}])
def test_lab_refuses_settings_out_of_range(api, change):
    assert api.post("/api/lab", json=change).status_code == 422
