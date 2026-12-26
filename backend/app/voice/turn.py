"""One turn of the call: hear (if audio), ask Prism, move the state machine. Audio is not kept."""
from . import call
from .keywords import only_filler
from .sarvam import Sarvam, SarvamError

YES_NO = ["yes", "no", "unsure"]
# step -> option id -> what it means, in the order first shown to Prism
CRITERIA = {
    "arrived": dict(zip(YES_NO, [
        "The reply says a water tanker came today",
        "The reply says no tanker came, or has not come yet",
        "The reply does not know, is unclear, or is about something else",
    ], strict=True)),
    "fill": {
        "full": "The village tank is full or nearly full",
        "half": "The village tank is about half full",
        "little": "The village tank has only a little water, or is empty",
        "unknown": "The reply does not say how much water there is",
    },
    "clean": {
        "yes": "The reply says the water is clean enough to drink",
        "no": "The reply says the water is dirty or not fit to drink",
        "unknown": "The reply does not say",
    },
    "confirm": dict(zip(YES_NO, [
        "The reply agrees that the summary is right",
        "The reply says the summary is wrong",
        "The reply does not know or is unclear",
    ], strict=True)),
}  # fmt: skip


async def understand(client: Sarvam, step: str, question: str, reply: str) -> tuple[str, float]:
    """Option order shifts Prism's answer, so ask in both orders and average."""
    options = list(CRITERIA[step].items())
    questions = {
        name: {"type": "choice", "instructions": "What does the reply answer to the question asked?",
               "criteria": dict(order)}
        for name, order in (("forward", options), ("reverse", options[::-1]))
    }  # fmt: skip
    answers = await client.understand({"question_asked": question, "reply": reply}, questions)
    try:
        first, second = answers["forward"]["probabilities"], answers["reverse"]["probabilities"]
        mean = {option: (float(first.get(option, 0)) + float(second.get(option, 0))) / 2 for option, _ in options}
    except (KeyError, TypeError, ValueError, AttributeError):
        raise SarvamError("Prism reply had an unexpected shape") from None
    best = max(mean, key=mean.get)
    return best, mean[best]


async def take_turn(
    state: call.CallState,
    client: Sarvam,
    *,
    audio: bytes | None = None,
    text: str | None = None,
    key: str | None = None,
) -> call.Step:
    """Pass exactly one of audio (16 kHz mono WAV), typed text or a keypad key."""
    if key is not None or state.step == "end":
        return call.advance(state, key=key)
    if audio is not None:
        try:
            text = await client.hear(audio)
        except SarvamError:
            return call.speech_down(state)
    text = (text or "").strip()
    if not only_filler(text):
        try:
            choice, confidence = await understand(client, state.step, call.current(state).line_hi, text)
        except SarvamError:
            pass  # the words decide
        else:
            return call.advance(state, transcript=text, choice=choice, confidence=confidence)
    return call.advance(state, transcript=text)
