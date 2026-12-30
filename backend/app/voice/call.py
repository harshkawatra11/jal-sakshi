"""The village call as a fixed state machine. No network and no model writes what the villager hears."""
from dataclasses import dataclass, field

from app.engine.types import Answer

from .keywords import fill_level, yes_no

THRESHOLD = 0.7
KEYWORD_CONFIDENCE = 0.8  # word matching gives no probability; this only marks it as above the bar

ARRIVED_TEXT = {
    "yes": ("टैंकर आया", "the tanker came"),
    "no": ("टैंकर नहीं आया", "the tanker did not come"),
    "unsure": ("टैंकर आने का पक्का पता नहीं", "not sure if the tanker came"),
}
FILL_TEXT = {
    "full": ("टंकी पूरी भरी है", "the tank is full"),
    "half": ("टंकी आधी भरी है", "the tank is half full"),
    "little": ("टंकी में थोड़ा पानी है", "the tank has a little water"),
    "unknown": ("टंकी में कितना पानी है, यह पता नहीं", "the water level is not known"),
}
SUMMARIES = {(a, f): (f"{ARRIVED_TEXT[a][0]}, और {FILL_TEXT[f][0]}", f"{ARRIVED_TEXT[a][1]}, and {FILL_TEXT[f][1]}")
             for a in ARRIVED_TEXT for f in FILL_TEXT}  # fmt: skip

# Clip name to (Hindi, English). scripts/render_prompts.py turns each into web/public/voice/<name>.wav.
LINES = {
    "arrived": (
        "नमस्ते, जल साक्षी से बोल रहे हैं। क्या आज आपके गाँव में पानी का टैंकर आया?",
        "Hello, this is JAL SAKSHI. Did a water tanker come to your village today?",
    ),
    "fill": (
        "अभी गाँव की टंकी में कितना पानी है: पूरा, आधा, या थोड़ा?",
        "How much water is in the village tank now: full, half or a little?",
    ),
    "clean": ("क्या पानी पीने लायक साफ़ है?", "Is the water clean enough to drink?"),
    "end": ("धन्यवाद। आपका जवाब दर्ज हो गया।", "Thank you. Your answer is recorded."),
    "keys_yesno": ("हाँ के लिए 1 दबाएँ, नहीं के लिए 2 दबाएँ।", "Press 1 for yes, 2 for no."),
    "keys_fill": (
        "पूरा के लिए 1, आधा के लिए 2, थोड़ा के लिए 3 दबाएँ।",
        "Press 1 for full, 2 for half, 3 for a little.",
    ),
} | {
    f"confirm_{a}_{f}": (f"आपने कहा: {hi}. सही है?", f"You said: {en}. Is that right?")
    for (a, f), (hi, en) in SUMMARIES.items()
}

YES_NO_KEYS = {"1": "yes", "2": "no"}
KEYS = {"arrived": YES_NO_KEYS, "fill": {"1": "full", "2": "half", "3": "little"},
        "clean": YES_NO_KEYS, "confirm": YES_NO_KEYS}  # fmt: skip


@dataclass
class CallState:
    contact: str = ""
    step: str = "arrived"
    attempts: int = 0
    keypad: bool = False
    restarted: bool = False
    arrived: str = "unsure"
    fill: str = "unknown"
    clean: str = "unknown"
    confidence: float = 0.0  # of the arrived answer, which decides payment
    transcripts: list[str] = field(default_factory=list)
    readers: list[str] = field(default_factory=list)  # who settled each spoken reply: prism, parser, 105b or nobody


@dataclass
class Step:
    step: str
    line_hi: str
    line_en: str
    audio: str
    done: bool = False
    keypad: bool = False
    answer: Answer | None = None


def start(contact: str = "") -> CallState:
    return CallState(contact=contact)


def current(state: CallState) -> Step:
    clip = f"confirm_{state.arrived}_{state.fill}" if state.step == "confirm" else state.step
    hi, en = LINES[clip]
    if state.step == "end":
        answer = Answer(
            state.arrived, state.fill, state.clean, state.confidence, " | ".join(state.transcripts), state.contact
        )
        return Step("end", hi, en, f"/voice/{clip}.wav", done=True, answer=answer)
    if state.keypad:
        clip = "keys_fill" if state.step == "fill" else "keys_yesno"
        hi, en = f"{hi} {LINES[clip][0]}", f"{en} {LINES[clip][1]}"
    return Step(state.step, hi, en, f"/voice/{clip}.wav", keypad=state.keypad)


def speech_down(state: CallState) -> Step:
    """The reply could not be heard. That is our fault, so it does not use up a try."""
    if state.step != "end":
        state.keypad = True
    return current(state)


def _words_say(step: str, text: str) -> str:
    return fill_level(text) if step == "fill" else yes_no(text, step)


def advance(
    state: CallState,
    *,
    transcript: str | None = None,
    key: str | None = None,
    choice: str | None = None,
    confidence: float = 1.0,
) -> Step:
    """One reply. `choice` and `confidence` come from turn.read; without them the parser decides."""
    if state.step == "end":
        return current(state)
    if key is not None:
        choice, confidence = KEYS[state.step].get(key), 1.0
    else:
        text = (transcript or "").strip()
        if text:
            state.transcripts.append(text)
        if choice is None or not text:
            choice, confidence = _words_say(state.step, text), KEYWORD_CONFIDENCE

    if choice in KEYS[state.step].values() and confidence >= THRESHOLD:
        _accept(state, choice, confidence)
    elif state.keypad:
        _accept(state, "unknown" if state.step in ("fill", "clean") else "unsure", 0.0)
    else:
        state.attempts += 1
        state.keypad = state.attempts >= 2
    return current(state)


def _go(state: CallState, step: str) -> None:
    state.step, state.attempts, state.keypad = step, 0, False


def _accept(state: CallState, value: str, confidence: float) -> None:
    if state.step == "arrived":
        state.arrived, state.confidence = value, confidence
        _go(state, "fill")
    elif state.step == "fill":
        state.fill = value
        _go(state, "clean" if state.arrived == "yes" else "confirm")
    elif state.step == "clean":
        state.clean = value
        _go(state, "confirm")
    elif value == "yes":
        _go(state, "end")
    elif value == "no" and not state.restarted:
        state.restarted = True
        state.arrived, state.fill, state.clean, state.confidence = "unsure", "unknown", "unknown", 0.0
        _go(state, "arrived")
    else:  # never confirmed, so nothing is claimed: not arrival, and not the tank level that feeds our estimate
        state.arrived, state.fill, state.clean, state.confidence = "unsure", "unknown", "unknown", 0.0
        _go(state, "end")
