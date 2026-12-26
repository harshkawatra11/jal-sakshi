import json

import httpx

from app.voice import call
from app.voice.sarvam import Sarvam
from app.voice.turn import take_turn


def fake(transcript="हाँ आ गया", probs=None, prism_status=200, hear_status=200, log=None):
    def handler(request):
        if log is not None:
            log.append((request.url.path, request.content))
        if request.url.path == "/speech-to-text":
            return httpx.Response(hear_status, json={"transcript": transcript})
        answers = {name: {"choice": "-", "probabilities": p} for name, p in (probs or {}).items()}
        return httpx.Response(prism_status, json={"answers": answers})

    return Sarvam(api_key="test-key", transport=httpx.MockTransport(handler), retry_wait=0)


def both(yes, no, unsure):
    p = {"yes": yes, "no": no, "unsure": unsure}
    return {"forward": p, "reverse": p}


async def test_audio_is_heard_then_understood_with_options_in_both_orders():
    log = []
    state = call.start()
    step = await take_turn(state, fake(probs=both(0.9, 0.05, 0.05), log=log), audio=b"wav")
    assert step.step == "fill" and state.arrived == "yes" and state.confidence == 0.9
    body = json.loads(log[1][1])
    assert body["state"] == {"question_asked": call.LINES["arrived"][0], "reply": "हाँ आ गया"}
    forward, reverse = (list(body["questions"][n]["criteria"]) for n in ("forward", "reverse"))
    assert forward == reverse[::-1] == ["yes", "no", "unsure"]
    assert body["questions"]["forward"]["type"] == "choice"
    # /v2/systemone answers 422 to "question" or "options"; it wants exactly these fields
    assert all(set(q) == {"type", "instructions", "criteria"} for q in body["questions"].values())


async def test_confidence_is_the_average_of_both_orders():
    probs = {"forward": {"yes": 0.9, "no": 0.1, "unsure": 0}, "reverse": {"yes": 0.4, "no": 0.6, "unsure": 0}}
    state = call.start()
    step = await take_turn(state, fake(probs=probs), text="वो")
    assert step.step == "arrived" and state.attempts == 1  # 0.65 is below 0.7


async def test_prism_down_falls_back_to_words_and_no_wins():
    state = call.start()
    step = await take_turn(state, fake(transcript="नहीं आया", prism_status=503), audio=b"wav")
    assert step.step == "fill" and state.arrived == "no"


async def test_prism_malformed_falls_back_to_words():
    state = call.start()
    await take_turn(state, fake(probs={}), text="हाँ आ गया")
    assert state.arrived == "yes"


async def test_no_key_still_takes_typed_replies():
    state = call.start()
    await take_turn(state, Sarvam(api_key=""), text="नहीं आया")
    assert state.arrived == "no"


async def test_speech_down_goes_to_keypad():
    step = await take_turn(call.start(), fake(hear_status=500), audio=b"wav")
    assert step.keypad and step.step == "arrived"


async def test_keypad_needs_no_network():
    log = []
    step = await take_turn(call.start(), fake(log=log), key="1")
    assert step.step == "fill" and log == []


async def test_fill_step_asks_prism_about_the_tank():
    log = []
    state = call.start()
    call.advance(state, key="1")
    probs = {n: {"full": 0, "half": 0.95, "little": 0.05, "unknown": 0} for n in ("forward", "reverse")}
    await take_turn(state, fake(probs=probs, log=log), text="आधा")
    assert state.fill == "half"
    assert list(json.loads(log[0][1])["questions"]["forward"]["criteria"]) == ["full", "half", "little", "unknown"]


async def test_a_grunt_is_never_an_answer_even_if_prism_would_say_yes():
    for grunt in ("हम्म", "हूँ।", "hmm", "हेलो हेलो", "उम्म"):
        log = []
        state = call.start()
        step = await take_turn(state, fake(probs=both(0.99, 0.0, 0.01), log=log), text=grunt)
        assert step.step == "arrived" and state.arrived == "unsure" and log == [], grunt
