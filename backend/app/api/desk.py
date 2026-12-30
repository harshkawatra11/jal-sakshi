"""One visitor's demo: the world, the village calls made in it, and how much voice it has used."""
import asyncio
import io
import secrets
import time
import wave
from dataclasses import dataclass, field
from datetime import datetime

from app.db.store import Store
from app.engine.ops import COMMANDS, Ops
from app.engine.snapshot import DistrictState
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
    """console=True adds the operations layer. Without it the desk behaves as the first release did."""

    def __init__(self, seed: int = 1, mode: str = "storm", console: bool = False, weather=None, start=None):
        self.world = World(seed=seed, mode=mode, weather=weather, start=start)
        self.ops = Ops(self.world) if console else None
        self.calls: dict[str, Call] = {}
        self.turns = 0
        self.sims: dict[str, dict] = {}
        self.store, self.sid, self.seq = None, "", 0

    @classmethod
    def restore(cls, store: Store, sid: str) -> "Desk | None":
        """The district as it was, from its opening and its commands. A mismatch is refused, not hidden."""
        kept = store.load(sid)
        if kept is None:
            return None
        opened, events = kept
        desk = cls(opened["seed"], opened["mode"], console=True, weather=opened["weather"],
                   start=(opened["opened_day"], opened["opened_h"]))
        for e in events:
            getattr(desk.ops, e["command"])(**e["args"])
            if DistrictState.of(desk.ops).fingerprint() != e["check"]:
                raise RuntimeError(f"replay of {sid} differs at event {e['seq']}")
        desk.store, desk.sid, desk.seq = store, sid, len(events)
        desk.ops.written = {
            "readings": len(desk.ops.readings), "plans": len(desk.ops.plans), "done": len(desk.ops.done),
            "lost": len(desk.world.lost), "log": len(desk.ops.log), "ledger": len(desk.world.ledger),
        }
        return desk

    def keep_in(self, store: Store, sid: str) -> None:
        self.store, self.sid = store, sid
        store.open(sid, self.ops)

    def do(self, command: str, **args) -> None:
        """The only way a console session changes. The command is stored with what it produced."""
        if command not in COMMANDS:
            raise ValueError(command)
        getattr(self.ops, command)(**args)
        self.seq += 1
        if self.store:
            self.store.record(self.sid, self.ops, self.seq, command, args)

    def view(self) -> dict:
        state = self.world.state()
        if not self.ops:
            return state
        paths = {}
        for t in state["planned"]:  # many trips share a road, so each road is sent once
            route = t["route"]
            line = route.pop("path")
            key = f"{t['well_id']}|{t['village_id']}|{len(line)}|{route['km']:.2f}"
            if key not in paths:
                paths[key] = [[round(a, 5), round(b, 5)] for a, b in line]
            t["path"] = key
        return state | {"paths": paths, "ops": self.ops.view()}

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
        if self.ops:
            self.do("answer", bill_id=made.bill_id, answer=public(answer))
        else:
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
