"""One turn of the call: hear (if audio), read the reply, move the state machine. Audio is not kept.

Three readers, in this order. Prism gives a choice and a probability. If it is unsure or down, our own parser looks for
known words. If the parser cannot settle it, Sarvam 105B reads the whole reply, which helps when it is angry, worried
or indirect. If there is still a doubt, the question is asked again.
"""
import json

from . import call
from .keywords import fill_level, not_an_answer, says_unsure, yes_no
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


SYSTEM = """A villager was asked a question on a phone call about water tankers. Decide what the reply means.
Question: {question}
{options}
The reply may be angry, worried, sarcastic or indirect, and may be in Hindi, Marwari, English or a mix.
Read the meaning of the whole reply, not single words. "Yes, speak" is not an answer.
A tanker that came empty, or on another day, did not bring water today. If you are in doubt, choose {doubt}."""


async def ask_105b(client: Sarvam, step: str, question: str, reply: str) -> str | None:
    """The meaning as one of the step's options, or None when 105B is down or answers with anything else."""
    options = CRITERIA[step]
    system = SYSTEM.format(question=question, options="\n".join(f"{k} = {v}" for k, v in options.items()), doubt=[*options][-1])
    tool = {"type": "function", "function": {
        "name": "record", "description": "Record what the reply means",
        "parameters": {"type": "object", "required": ["meaning"],
                       "properties": {"meaning": {"type": "string", "enum": [*options]}}},
    }}  # fmt: skip
    try:
        message = await client.converse(
            [{"role": "system", "content": system}, {"role": "user", "content": reply}],
            tools=[tool], tool_choice={"type": "function", "function": {"name": "record"}}, timeout=5,
        )  # fmt: skip
        meaning = json.loads(message["tool_calls"][0]["function"]["arguments"])["meaning"]
    except (SarvamError, KeyError, IndexError, TypeError, ValueError):
        return None
    return meaning if meaning in options else None


async def read(client: Sarvam, step: str, question: str, reply: str) -> tuple[str, float, str]:
    """(choice, confidence, reader). A choice that settles nothing comes back as unsure, and is asked again."""
    again = ("unsure", 0.0, "nobody")
    if not reply or not_an_answer(reply, step):
        return again
    clear = call.KEYS[step].values()
    try:
        leaning, confidence = await understand(client, step, question, reply)
    except SarvamError:
        leaning = None
    else:
        if leaning in clear and confidence >= call.THRESHOLD:
            return leaning, confidence, "prism"
    parsed = fill_level(reply) if step == "fill" else yes_no(reply, step)
    if parsed in clear and leaning in (parsed, None):
        return parsed, call.KEYWORD_CONFIDENCE, "parser"
    if says_unsure(reply):
        return again
    meaning = await ask_105b(client, step, question, reply)
    # 105B is believed when it agrees with one of the other two, or when Prism could not be asked and the parser had no view.
    if meaning in clear and (meaning in (leaning, parsed) or (leaning is None and parsed not in clear)):
        return meaning, call.KEYWORD_CONFIDENCE, "105b"
    return again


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
    choice, confidence, reader = await read(client, state.step, call.current(state).line_hi, text)
    state.readers.append(reader)
    return call.advance(state, transcript=text, choice=choice, confidence=confidence)
