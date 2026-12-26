from dataclasses import asdict

import pytest

from app.voice import call


def said(state, text):
    return call.advance(state, transcript=text)


def press(state, key):
    return call.advance(state, key=key)


def test_opening_step():
    step = call.current(call.start("98xxxxxx12"))
    assert step.step == "arrived" and not step.done and step.answer is None
    assert step.line_hi == "नमस्ते, जल साक्षी से बोल रहे हैं। क्या आज आपके गाँव में पानी का टैंकर आया?"
    assert step.audio == "/voice/arrived.wav"


def test_full_yes_path():
    state = call.start("98xxxxxx12")
    assert said(state, "हाँ आ गया").step == "fill"
    assert said(state, "आधा है").step == "clean"
    step = said(state, "हाँ साफ है")
    assert step.step == "confirm" and step.audio == "/voice/confirm_yes_half.wav"
    assert step.line_hi == "आपने कहा: टैंकर आया, और टंकी आधी भरी है. सही है?"
    step = said(state, "सही है")
    assert step.step == "end" and step.done
    assert asdict(step.answer) == {
        "arrived": "yes",
        "fill": "half",
        "clean": "yes",
        "confidence": call.KEYWORD_CONFIDENCE,
        "transcript": "हाँ आ गया | आधा है | हाँ साफ है | सही है",
        "contact": "98xxxxxx12",
    }


def test_full_no_path_skips_clean():
    state = call.start()
    said(state, "नहीं आया")
    step = said(state, "थोड़ा")
    assert step.step == "confirm" and step.audio == "/voice/confirm_no_little.wav"
    answer = said(state, "हाँ").answer
    assert (answer.arrived, answer.fill, answer.clean) == ("no", "little", "unknown")


def test_prism_choice_overrides_the_words():
    state = call.start()
    call.advance(state, transcript="वो वाला", choice="no", confidence=0.93)
    assert state.arrived == "no" and state.confidence == 0.93


def test_low_confidence_repeats_then_keypad_then_records_unsure():
    state = call.start()
    step = call.advance(state, transcript="x", choice="yes", confidence=0.69)
    assert step.step == "arrived" and not step.keypad and step.audio == "/voice/arrived.wav"
    step = call.advance(state, transcript="x", choice="yes", confidence=0.5)
    assert step.step == "arrived" and step.keypad and step.audio == "/voice/keys_yesno.wav"
    assert call.LINES["keys_yesno"][0] in step.line_hi
    assert call.advance(state, transcript="x", choice="unsure", confidence=0.99).step == "fill"
    assert state.arrived == "unsure" and state.confidence == 0.0


@pytest.mark.parametrize("key,expected", [("1", "yes"), ("2", "no")])
def test_keypad_answers_arrived(key, expected):
    state = call.start()
    assert press(state, key).step == "fill"
    assert state.arrived == expected and state.confidence == 1.0


def test_keypad_path_to_the_end():
    state = call.start()
    press(state, "1")
    assert press(state, "3").step == "clean" and state.fill == "little"
    assert press(state, "2").step == "confirm" and state.clean == "no"
    answer = press(state, "1").answer
    assert (answer.arrived, answer.fill, answer.clean, answer.transcript) == ("yes", "little", "no", "")


def test_wrong_key_counts_as_unclear():
    state = call.start()
    assert press(state, "9").step == "arrived"
    assert press(state, "9").keypad
    assert press(state, "9").step == "fill" and state.arrived == "unsure"


def test_noise_and_silence_never_become_an_answer():
    state = call.start()
    said(state, "")
    step = said(state, "खर्र हम्म")
    assert step.keypad and state.arrived == "unsure"


def test_speech_down_offers_the_keypad_without_using_up_tries():
    state = call.start()
    for _ in range(4):
        step = call.speech_down(state)
        assert step.step == "arrived" and step.keypad
    assert press(state, "2").step == "fill" and state.arrived == "no"


def test_confirm_no_restarts_once_then_records_unsure():
    state = call.start()
    for key in ("2", "1"):
        press(state, key)
    step = press(state, "2")
    assert step.step == "arrived" and state.arrived == "unsure" and state.fill == "unknown"
    for key in ("2", "1"):
        press(state, key)
    step = press(state, "2")
    assert step.done and step.answer.arrived == "unsure"


def test_unconfirmed_answer_is_not_kept():
    state = call.start()
    said(state, "नहीं आया")
    said(state, "थोड़ा")
    for _ in range(3):
        step = said(state, "क्या")
    assert step.done and step.answer.arrived == "unsure"


def test_nothing_changes_after_the_end():
    state = call.start()
    for key in ("1", "1", "1", "1"):
        press(state, key)
    assert press(state, "2").answer.arrived == "yes"


def test_twelve_summaries_and_every_line_has_a_clip():
    assert len(call.SUMMARIES) == 12
    assert len(call.LINES) == 4 + 2 + 12
    for hi, en in call.LINES.values():
        assert hi and en and not set("\u2013\u2014") & set(hi + en)
