"""The HTTP contract. Planning runs in worker threads; voice turns wait on the network without a session lock."""
import json
from contextlib import contextmanager
from functools import lru_cache
from threading import Lock
from typing import Literal

from fastapi import APIRouter, HTTPException, Request, Response
from pydantic import BaseModel, Field
from starlette.concurrency import run_in_threadpool
from starlette.datastructures import UploadFile

from app.engine.lab import run_lab
from app.engine.ops import Stale
from app.voice import assistant
from app.voice.sarvam import Sarvam

from . import static
from .desk import MAX_AUDIO_BYTES, BadAudio, NoContactLeft, check_audio, say

router = APIRouter(prefix="/api")
SILENT = Sarvam(api_key="")  # every call on it fails at once, so the keys and word matching take over
MAX_TEXT = 300
DAY = {"Cache-Control": "public, max-age=86400"}


def fail(status: int, error: str, message: str) -> HTTPException:
    return HTTPException(status, {"error": error, "message": message})


@contextmanager
def known(what: str):
    """Only a wrong id becomes a 404. Wrap nothing but the lookup or call that takes the id."""
    try:
        yield
    except KeyError:
        raise fail(404, "not_found", f"That {what} is not in this session.") from None


def change(desk, command: str, first_release, **args) -> None:
    """A console session changes only through a stored command; a session without one changes its world."""
    if desk.ops is None:
        first_release(desk.world)
        return
    try:
        desk.do(command, **args)
    except Stale as err:
        raise fail(409, "plan_changed", str(err)) from None


def sent(body: dict) -> Response:
    """A district is 200 KB of plain values, so it goes straight to JSON without a second walk to check its types."""
    return Response(json.dumps(body, ensure_ascii=False, allow_nan=False, separators=(",", ":")), media_type="application/json")


def store(request: Request):
    return request.app.state.store


class NewSession(BaseModel):
    mode: Literal["storm", "live"] = "storm"
    seed: int = Field(1, ge=1, le=9999)
    console: bool = False


class Tick(BaseModel):
    hours: int = Field(ge=1, le=24)


class Decision(BaseModel):
    action: Literal["clear", "hold"]
    note: str = Field("", max_length=MAX_TEXT)


class CallRequest(BaseModel):
    billId: str


class Approval(BaseModel):
    tripIds: list[str] = Field(min_length=1, max_length=200)


class Window(BaseModel):
    from_h: float = Field(ge=-24, le=24 * 30)
    to_h: float = Field(ge=-24, le=24 * 30)


class Power(BaseModel):
    on: bool


class LabRun(BaseModel):
    heat: float = Field(0, ge=0, le=5)
    tankers: int = Field(8, ge=4, le=12)
    storm_days: int = Field(2, ge=0, le=5)
    false_rate: float = Field(0.1, ge=0, le=0.3)
    seed: int = Field(1, ge=1, le=9999)


class Tamper(BaseModel):
    index: int = Field(ge=0)


@router.get("/health")
def health(request: Request) -> dict:
    return {"ok": True, "voice": request.app.state.voice.available, "sessions": len(store(request))}


@router.post("/sessions")
def new_session(body: NewSession, request: Request) -> Response:
    sid, desk = store(request).create(body.mode, body.seed, console=body.console)
    if desk.ops:
        desk.keep_in(request.app.state.db, sid)
    return sent({"sid": sid, "state": desk.view()})


@router.get("/s/{sid}")
def state(sid: str, request: Request, since: int = -1) -> Response:
    with store(request).use(sid) as desk:
        if since == desk.world.version:
            return sent({"version": since, "changed": False})
        return sent(desk.view())


@router.post("/s/{sid}/tick")
def tick(sid: str, body: Tick, request: Request) -> Response:
    with store(request).use(sid) as desk:
        change(desk, "tick", lambda w: w.tick(body.hours), hours=body.hours)
        return sent(desk.view())


@router.post("/s/{sid}/plan")
def make_plan(sid: str, request: Request) -> Response:
    with store(request).use(sid) as desk:
        change(desk, "plan", lambda w: w.make_plan())
        return sent(desk.view())


@router.post("/s/{sid}/plan/{trip_id}/approve")
def approve(sid: str, trip_id: str, request: Request) -> Response:
    with store(request).use(sid) as desk:
        with known("trip"):
            change(desk, "approve", lambda w: w.approve(trip_id), trip_ids=[trip_id])
        return sent(desk.view())


@router.post("/s/{sid}/plan/approve")
def approve_many(sid: str, body: Approval, request: Request) -> Response:
    """The trips the engineer has on screen. All are approved, or none if one of them is no longer planned."""
    with store(request).use(sid) as desk:
        open_ids = {t.id for t in desk.world.planned if not t.approved}
        wanted = dict.fromkeys(body.tripIds)
        if not open_ids.issuperset(wanted):
            raise fail(409, "plan_changed", "The plan has changed. Look at it again before you approve.")
        change(desk, "approve", lambda w: [w.approve(t) for t in wanted], trip_ids=list(wanted))
        return sent(desk.view())


@router.post("/s/{sid}/warnings")
def add_warning(sid: str, body: Window, request: Request) -> Response:
    with store(request).use(sid) as desk:
        if not 0 < body.to_h - body.from_h <= 72:
            raise fail(400, "window", "A warning needs a start before its end, at most 72 hours apart.")
        change(desk, "warn", lambda w: w.add_warning(body.from_h, body.to_h), from_h=body.from_h, to_h=body.to_h)
        return sent(desk.view())


@router.delete("/s/{sid}/warnings")
def clear_warnings(sid: str, request: Request) -> Response:
    with store(request).use(sid) as desk:
        change(desk, "clear_warnings", lambda w: w.clear_warnings())
        return sent(desk.view())


@router.post("/s/{sid}/wells/{well_id}/power")
def well_power(sid: str, well_id: str, body: Power, request: Request) -> Response:
    with store(request).use(sid) as desk:
        with known("well"):
            change(desk, "power", lambda w: w.set_well_power(well_id, body.on), well_id=well_id, on=body.on)
        return sent(desk.view())


@router.get("/s/{sid}/bills/{bill_id}")
def bill(sid: str, bill_id: str, request: Request) -> dict:
    with store(request).use(sid) as desk, known("bill"):
        return desk.bill_detail(bill_id)


@router.post("/s/{sid}/bills/{bill_id}/decide")
def decide(sid: str, bill_id: str, body: Decision, request: Request) -> Response:
    with store(request).use(sid) as desk:
        with known("bill"):
            change(desk, "decide", lambda w: w.decide(bill_id, body.action, body.note),
                   bill_id=bill_id, action=body.action, note=body.note)
        return sent(desk.view())


@router.post("/s/{sid}/bills/{bill_id}/missed")
def missed(sid: str, bill_id: str, request: Request) -> Response:
    """Nobody picked up. This never holds a payment; the next contact is tried."""
    with store(request).use(sid) as desk:
        with known("bill"):
            contact = desk.world.next_contact(bill_id)
        if contact is None:
            raise fail(409, "no_contact_left", "Three calls have been made. An engineer decides now.")
        change(desk, "missed", lambda w: w.record_missed(bill_id), bill_id=bill_id)
        return sent(desk.view())


@router.post("/s/{sid}/calls")
def start_call(sid: str, body: CallRequest, request: Request) -> dict:
    with store(request).use(sid) as desk:
        try:
            with known("bill"):
                made = desk.start_call(body.billId)
        except NoContactLeft:
            raise fail(409, "no_contact_left", "Three calls have been made. An engineer decides now.") from None
        return {"callId": made.id, "url": f"/call/{sid}/{made.id}"}


@router.get("/s/{sid}/calls/{call_id}")
def call_step(sid: str, call_id: str, request: Request) -> dict:
    with known("call"):
        return store(request).get(sid).calls[call_id].view()


async def _reply(request: Request, keys: bool) -> dict:
    """The one thing sent: audio as a form file, or {"text"} or {"key"} as JSON."""
    if int(request.headers.get("content-length") or 0) > MAX_AUDIO_BYTES + 10_000:
        raise fail(413, "too_large", "The recording is too long. Keep it under 25 seconds.")
    if request.headers.get("content-type", "").startswith("multipart/form-data"):
        async with request.form(max_files=1, max_fields=2) as form:
            part = form.get("audio")
            if not isinstance(part, UploadFile):
                raise fail(400, "no_audio", "No recording was sent.")
            audio = await part.read(MAX_AUDIO_BYTES + 1)
        try:
            check_audio(audio)
        except BadAudio as err:
            raise fail(413 if "long" in str(err) else 400, "audio", str(err)) from None
        return {"audio": audio}
    try:
        body = await request.json()
    except ValueError:
        body = None
    if isinstance(body, dict):
        text, key = body.get("text"), body.get("key")
        if keys and isinstance(key, str) and key in ("1", "2", "3"):
            return {"key": key}
        if isinstance(text, str) and text.strip():
            return {"text": text.strip()[:MAX_TEXT]}
    raise fail(400, "no_reply", "Send a recording, a line of text or a key.")


def _voice(request: Request, desk, reply: dict) -> Sarvam:
    """The live client while there is budget. A key press costs nothing, so it never uses any."""
    app = request.app.state
    return app.voice if "key" not in reply and app.voice.available and app.budget.take(desk) else SILENT


@router.post("/s/{sid}/calls/{call_id}/say")
async def call_say(sid: str, call_id: str, request: Request) -> dict:
    desk = store(request).get(sid)
    with known("call"):
        made = desk.calls[call_id]
    reply = await _reply(request, keys=True)
    out = await say(made, _voice(request, desk, reply), **reply)
    if out["done"]:

        def record():
            with store(request).use(sid) as locked:
                locked.finish_call(made)

        await run_in_threadpool(record)
    return out


@router.post("/s/{sid}/ask")
async def ask(sid: str, request: Request) -> dict:
    """The engineer's question. It reads a copy of the session and can change nothing."""
    desk = store(request).get(sid)
    reply = await _reply(request, keys=False)

    def copy():
        with store(request).use(sid) as locked:
            return assistant.snapshot(locked.world, locked.ops)

    snap = await run_in_threadpool(copy)
    return await assistant.ask(snap, _voice(request, desk, reply), **reply)


@router.get("/s/{sid}/ledger")
def ledger(sid: str, request: Request) -> dict:
    with store(request).use(sid) as desk:
        return desk.world.ledger_view()


@router.post("/s/{sid}/ledger/tamper")
def tamper(sid: str, body: Tamper, request: Request) -> dict:
    with store(request).use(sid) as desk:
        try:
            return desk.world.tampered_view(body.index)
        except IndexError:
            raise fail(404, "not_found", "That entry is not in the ledger.") from None


_one_run = Lock()  # a run keeps one processor busy, so visitors take turns


@lru_cache(maxsize=256)
def _lab(heat: float, tankers: int, storm_days: int, false_rate: float, seed: int) -> dict:
    return run_lab(heat=heat, tankers=tankers, storm_days=storm_days, false_rate=false_rate, seed=seed)


@router.post("/lab")
def lab(body: LabRun) -> dict:
    """Fourteen days run three ways on the same demand, storms and false trips."""
    with _one_run:
        return _lab(round(body.heat, 1), body.tankers, body.storm_days, round(body.false_rate, 2), body.seed)


@router.get("/roads")
def roads(request: Request) -> Response:
    if "gzip" in request.headers.get("accept-encoding", ""):
        packed = {"Content-Encoding": "gzip", "Vary": "Accept-Encoding"}
        return Response(static.roads_packed(), media_type="application/geo+json", headers=DAY | packed)
    return Response(static.roads_geojson(), media_type="application/geo+json", headers=DAY)


@router.get("/method")
def method() -> dict:
    return static.method()
