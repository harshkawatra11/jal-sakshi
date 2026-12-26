"""One visitor's demo: the world, the village calls made in it, and how much voice it has used."""
import asyncio
import io
import secrets
import time
import wave
from dataclasses import dataclass, field
from datetime import datetime

from app.engine.types import public
from app.engine.world import IST, World
from app.voice import call
from app.voice.sarvam import Sarvam
from app.voice.turn import take_turn

MAX_AUDIO_BYTES = 1_000_000
MAX_AUDIO_S = 25
TURNS_PER_SESSION = 30
STALE_CALL_S = 90  # a half-finished call left this long starts again from the first question
NOT_CLEAR = "Not clear, so it is asked again"


class NoContactLeft(Exception):
    """Three attempts have been made on this bill."""


class BadAudio(ValueError):
    pass


def check_audio(audio: bytes) -> None:
    if len(audio) > MAX_AUDIO_BYTES:
        raise BadAudio("The recording is too long.")
    try:
        with wave.open(io.BytesIO(audio)) as wav:
            seconds = wav.getnframes() / wav.getframerate()
    except (wave.Error, EOFError, ZeroDivisionError):
        raise BadAudio("The recording could not be read.") from None
    if seconds > MAX_AUDIO_S:
        raise BadAudio("The recording is too long.")


class VoiceBudget:
    """Paid voice turns left today, over all visitors. When it runs out, keys and word matching still work."""

    def __init__(self, daily_max: int, today=lambda: datetime.now(IST).date()):
        self.daily_max, self._today = daily_max, today
        self._day, self._used = today(), 0

    def take(self, desk: "Desk") -> bool:
        if self._today() != self._day:
            self._day, self._used = self._today(), 0
        if desk.turns >= TURNS_PER_SESSION or self._used >= self.daily_max:
            return False
        desk.turns += 1
        self._used += 1
        return True


@dataclass
class Call:
    id: str
    bill_id: str
    village: str
    state: call.CallState
    lines: list[dict] = field(default_factory=list)
    touched: float = field(default_factory=time.monotonic)
    recorded: bool = False
    lock: asyncio.Lock = field(default_factory=asyncio.Lock)

    def view(self) -> dict:
        step = call.current(self.state)
        return {
            "callId": self.id,
            "village": self.village,
            "step": step.step,
            "line_hi": step.line_hi,
            "line_en": step.line_en,
            "audio": step.audio,
            "done": step.done,
            "keypad": step.keypad,
            "answer": public(step.answer) if step.answer else None,
        }


class Desk:
    def __init__(self, seed: int = 1, mode: str = "storm"):
        self.world = World(seed=seed, mode=mode)
        self.calls: dict[str, Call] = {}
        self.turns = 0

    # Call these three while holding the session's lock.

    def start_call(self, bill_id: str) -> Call:
        """Opens a call to the next contact, or returns the one already open for this bill."""
        bill = self.world.bill_detail(bill_id)
        contact = bill["next_contact"]
        for open_call in self.calls.values():
            if open_call.bill_id == bill_id and not open_call.recorded and open_call.state.contact == contact:
                if time.monotonic() - open_call.touched > STALE_CALL_S:
                    open_call.state, open_call.lines = call.start(contact), []
                    open_call.touched = time.monotonic()
                return open_call
        if contact is None:
            raise NoContactLeft
        made = Call(secrets.token_urlsafe(6), bill_id, bill["bill"]["village_name"], call.start(contact))
        self.calls[made.id] = made
        return made

    def finish_call(self, made: Call) -> None:
        answer = call.current(made.state).answer
        if answer is None or made.recorded:
            return
        made.recorded = True
        self.world.record_answer(made.bill_id, answer)

    def bill_detail(self, bill_id: str) -> dict:
        detail = self.world.bill_detail(bill_id)
        by_contact = {c.state.contact: c for c in self.calls.values() if c.bill_id == bill_id and c.recorded}
        calls = []
        for answer in detail["calls"]:
            made = by_contact.get(answer["contact"])
            at_h = answer.pop("heard_h")
            calls.append(
                {
                    "callId": made.id if made else None,
                    "contact": answer["contact"],
                    "at_h": at_h,
                    "answer": answer,
                    "lines": made.lines if made else [],
                }
            )
        return detail | {"calls": calls}


async def say(made: Call, client: Sarvam, *, audio=None, text=None, key=None) -> dict:
    """One reply from the villager, with both sides written down for the engineer."""
    async with made.lock:
        state, asked = made.state, call.current(made.state)
        if asked.done:
            return made.view()
        said_before = len(state.transcripts)
        step = await take_turn(state, client, audio=audio, text=text, key=key)
        made.touched = time.monotonic()
        said = f"[{key}]" if key is not None else " ".join(state.transcripts[said_before:])
        if said:  # nothing is written down when we could not hear
            made.lines.append({"who": "system", "hi": asked.line_hi, "en": asked.line_en})
            moved = step.step != asked.step
            made.lines.append({"who": "resident", "hi": said, "en": _meaning(state, asked.step) if moved else NOT_CLEAR})
        return made.view() | {"heard": said}


def _meaning(state: call.CallState, step: str) -> str:
    if step == "arrived":
        return call.ARRIVED_TEXT[state.arrived][1]
    if step == "fill":
        return call.FILL_TEXT[state.fill][1]
    if step == "clean":
        return {"yes": "the water is clean", "no": "the water is not clean"}.get(state.clean, "not known")
    return "agreed" if state.step == "end" and state.confidence else "did not agree"
