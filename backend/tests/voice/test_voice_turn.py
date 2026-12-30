import json

import httpx

from app.voice import call
from app.voice.sarvam import Sarvam
from app.voice.turn import take_turn


def fake(transcript="हाँ आ गया", probs=None, prism_status=200, hear_status=200, log=None, says=None):
    def handler(request):
        if log is not None:
            log.append((request.url.path, request.content))
        if request.url.path == "/speech-to-text":
            return httpx.Response(hear_status, json={"transcript": transcript})
        if request.url.path == "/v2/chat/completions":
            if says is None:
                return httpx.Response(503)
            call_ = {"function": {"name": "record", "arguments": json.dumps({"meaning": says})}}
            return httpx.Response(200, json={"choices": [{"message": {"tool_calls": [call_]}}]})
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


async def heard(text, probs=None, says=None, prism_status=200):
    log, state = [], call.start()
    await take_turn(state, fake(probs=probs, says=says, prism_status=prism_status, log=log), text=text)
    return state, [path for path, _ in log]


async def test_a_sure_prism_is_believed_and_nobody_else_is_asked():
    state, paths = await heard("ड्राइवर पानी उतारकर चला गया", both(0.95, 0.02, 0.03), says="no")
    assert state.arrived == "yes" and state.readers == ["prism"] and paths == ["/v2/systemone"]


async def test_the_parser_settles_what_prism_only_leans_to():
    state, paths = await heard("रोज़ यही पूछते हो, पानी भेजते हो नहीं!", both(0.3, 0.55, 0.15), says="yes")
    assert state.arrived == "no" and state.readers == ["parser"] and paths == ["/v2/systemone"]


async def test_105b_reads_what_the_parser_cannot_settle():
    state, _ = await heard("वो लोग आज मेहरबान थे", both(0.6, 0.1, 0.3), says="yes")
    assert state.arrived == "yes" and state.readers == ["105b"]


async def test_105b_breaks_a_tie_between_prism_and_the_parser():
    state, _ = await heard("बाल्टी नहीं भरी", both(0.64, 0.3, 0.06), says="no")  # Prism leans yes, the words say no
    assert state.arrived == "no" and state.readers == ["105b"]


async def test_105b_alone_against_the_others_is_asked_again():
    state, _ = await heard("वो लोग आज मेहरबान थे", both(0.1, 0.3, 0.6), says="yes")
    assert state.step == "arrived" and state.attempts == 1 and state.readers == ["nobody"]


async def test_105b_covers_for_prism_when_it_is_down():
    state, _ = await heard("वो लोग आज मेहरबान थे", prism_status=503, says="yes")
    assert state.arrived == "yes" and state.readers == ["105b"]


async def test_every_reader_down_or_talking_nonsense_asks_again():
    for says in (None, "maybe"):
        state, _ = await heard("वो लोग आज मेहरबान थे", prism_status=503, says=says)
        assert state.step == "arrived" and state.attempts == 1


async def test_a_greeting_or_another_day_is_asked_again_even_if_prism_is_sure():
    for text in ("हाँ जी, बोलिए", "हाँ, कौन बोल रहा है?", "कल आया था", "पिछले हफ़्ते आया था"):
        state, paths = await heard(text, both(0.95, 0.03, 0.02), says="yes")
        assert state.step == "arrived" and paths == [], text


async def test_saying_i_do_not_know_is_never_turned_into_an_answer():
    state, paths = await heard("दूसरे गाँव में आया था, हमारा पता नहीं", prism_status=503, says="no")
    assert state.step == "arrived" and "/v2/chat/completions" not in paths


async def test_something_else_that_came_is_not_a_tanker():
    state, _ = await heard("बिजली का बिल भी बहुत आया है", prism_status=503, says="unsure")
    assert state.step == "arrived"


async def test_yesterday_beside_today_is_still_read():
    state, _ = await heard("आज नहीं आया, कल आया था", both(0.02, 0.95, 0.03))
    assert state.arrived == "no"
