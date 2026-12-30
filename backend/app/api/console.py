"""The operations console's own endpoints. Every one works on a session opened with {"console": true}."""
import asyncio
import json
import logging
import secrets
from typing import Literal

from fastapi import APIRouter, Request, Response
from fastapi.responses import StreamingResponse
from pydantic import BaseModel, Field
from starlette.concurrency import run_in_threadpool

from app.engine import replan, simulate, telemetry
from app.engine.ops import KINDS
from app.engine.snapshot import DistrictState

from .routes import MAX_TEXT, change, fail, known, sent, store

router = APIRouter(prefix="/api/s/{sid}")
log = logging.getLogger("jal-sakshi")
STREAM_S = 25  # then the browser opens a new one, so an idle tab never holds the service awake
SIMS_KEPT = 12
OPENING_RUNS = 64


class Reading(BaseModel):
    village_id: str
    source: Literal["sensor", "field", "resident", "delivery"]
    share: float = Field(ge=0, le=1)
    method: str = Field("", max_length=80)
    confidence: float = Field(1.0, gt=0, le=1)


class Note(BaseModel):
    note: str = Field("", max_length=MAX_TEXT)


class Verdict(Note):
    action: Literal["approve", "reject"]


class Happened(BaseModel):
    kind: Literal[KINDS]
    target: str = Field(max_length=48)
    value: float = Field(0.0, ge=0, le=720)
    hours: float = Field(24.0, ge=1, le=72)


class Scenario(BaseModel):
    well_id: str | None = None
    well_left: float = Field(1.0, ge=0, le=1)
    tankers_out: int = Field(0, ge=0, le=6)
    closed_village: str | None = None
    surge: float = Field(0.0, ge=0, le=0.5)


def console(request: Request, sid: str):
    return store(request).use(sid)


def ready(desk):
    if desk.ops is None:
        raise fail(409, "no_console", "This session was opened without the operations console.")
    return desk.ops


@router.get("/district/state")
def district_state(sid: str, request: Request) -> dict:
    with console(request, sid) as desk:
        ops = ready(desk)
        return desk.view() | {"fingerprint": DistrictState.of(ops).fingerprint()}


@router.get("/villages/{village_id}/forecast")
def forecast(sid: str, village_id: str, request: Request) -> dict:
    with console(request, sid) as desk, known("village"):
        return ready(desk).forecast(village_id)


@router.get("/forecasts")
def forecasts(sid: str, request: Request) -> Response:
    """Every village at once, so the console can open any of them without waiting."""
    with console(request, sid) as desk:
        ops = ready(desk)
        return sent({"version": ops.world.version, "villages": [ops.forecast(v) for v in ops.world.villages]})


@router.post("/observations")
def observe(sid: str, body: Reading, request: Request) -> Response:
    with console(request, sid) as desk:
        ready(desk)
        with known("village"):
            change(desk, "observe", None, **body.model_dump())
        return sent(desk.view())


@router.post("/plans/generate")
def generate(sid: str, request: Request) -> Response:
    with console(request, sid) as desk:
        ready(desk)
        change(desk, "plan", None)
        return sent(desk.view())


@router.get("/plans/{version}")
def plan(sid: str, version: int, request: Request) -> dict:
    with console(request, sid) as desk:
        row = next((p for p in ready(desk).plans if p["version"] == version), None)
        if row is None:
            raise fail(404, "not_found", "That plan is not in this session.")
        return row


@router.post("/plans/{version}/approve")
def approve_plan(sid: str, version: int, request: Request) -> Response:
    with console(request, sid) as desk:
        ready(desk)
        change(desk, "approve_plan", None, version=version)
        return sent(desk.view())


@router.post("/plans/{version}/reject")
def reject_plan(sid: str, version: int, body: Note, request: Request) -> Response:
    with console(request, sid) as desk:
        ready(desk)
        change(desk, "reject_plan", None, version=version, note=body.note)
        return sent(desk.view())


@router.post("/recommendations/{rec_id}")
def recommend(sid: str, rec_id: str, body: Verdict, request: Request) -> Response:
    with console(request, sid) as desk:
        ready(desk)
        try:
            change(desk, "recommend", None, rec_id=rec_id, action=body.action, note=body.note)
        except ValueError as err:
            raise fail(400, "not_here", str(err).capitalize() + ".") from None
        return sent(desk.view())


@router.post("/operations/events")
def report(sid: str, body: Happened, request: Request) -> Response:
    with console(request, sid) as desk:
        ready(desk)
        with known(body.kind.split("_")[0]):
            try:
                change(desk, "report", None, **body.model_dump())
            except ValueError as err:
                raise fail(400, "event", str(err).capitalize() + ".") from None
        return sent(desk.view())


@router.post("/operations/events/{event_id}/resolve")
def resolve(sid: str, event_id: str, request: Request) -> Response:
    with console(request, sid) as desk:
        ready(desk)
        with known("event"):
            change(desk, "resolve", None, event_id=event_id)
        return sent(desk.view())


@router.post("/operations/replan")
def replan_now(sid: str, request: Request) -> Response:
    with console(request, sid) as desk:
        ready(desk)
        change(desk, "replan", None)
        return sent(desk.view())


@router.get("/operations/exceptions")
def exceptions(sid: str, request: Request) -> dict:
    """Events still open, and every trip that cannot run as planned, with why."""
    with console(request, sid) as desk:
        ops = ready(desk)
        bad = replan.broken(ops.world, ops.closed_since)
        return {
            "events": [e for e in ops.events if e["status"] == "open"],
            "trips": [{"trip_id": k, "why": why} for k, why in bad.items()],
            "proposal": ops.proposal_view(),
        }


_opening_runs: dict[tuple[int, str], dict] = {}  # results on a district nobody has touched, the same for every visitor


def _run(app, sid: str, run: dict, world, opening: tuple[int, str] | None) -> None:
    db = app.state.db
    try:
        run["status"] = "running"
        with telemetry.span("simulate", seeds=simulate.SEEDS):
            run["result"] = simulate.run(world, run["setting"], on=lambda share: run.update(progress=share))
        run["status"] = "done"
        if opening and len(_opening_runs) < OPENING_RUNS:
            _opening_runs[opening] = run["result"]
        db.simulation(sid, run["id"], "done", run["state_version"], run["setting"], run["result"])
    except Exception:
        log.exception("simulation failed")
        run["status"] = "failed"
        db.simulation(sid, run["id"], "failed", run["state_version"], run["setting"])


@router.post("/simulations", status_code=202)
def start_simulation(sid: str, body: Scenario, request: Request) -> dict:
    """Queued at once, run in the background. Ask for the result with the id."""
    with console(request, sid) as desk:
        w = ready(desk).world
        if (body.well_id and body.well_id not in w.wells) or (body.closed_village and body.closed_village not in w.villages):
            raise fail(404, "not_found", "That place is not in this district.")
        if any(r["status"] in ("queued", "running") for r in desk.sims.values()):
            raise fail(409, "busy", "One simulation is already running. Its result comes first.")
        fresh = desk.seq == 0 and w.mode == "storm"  # nothing done yet, so every such district is the same one
        known_run = _opening_runs.get((w.seed, body.model_dump_json())) if fresh else None
        run = {"id": secrets.token_urlsafe(6), "status": "queued", "progress": 0.0, "state_version": w.version,
               "setting": body.model_dump(), "result": None}
        while len(desk.sims) >= SIMS_KEPT:
            del desk.sims[next(iter(desk.sims))]
        desk.sims[run["id"]] = run
        if known_run:
            run |= {"status": "done", "progress": 1.0, "result": known_run}
        else:
            world = simulate.fork(w)
    db = request.app.state.db
    if known_run:
        db.simulation(sid, run["id"], "queued", run["state_version"], run["setting"])
        db.simulation(sid, run["id"], "done", run["state_version"], run["setting"], known_run)
        return {"runId": run["id"], "status": "done"}
    db.simulation(sid, run["id"], "queued", run["state_version"], run["setting"])
    request.app.state.jobs.submit(_run, request.app, sid, run, world, (w.seed, body.model_dump_json()) if fresh else None)
    return {"runId": run["id"], "status": "queued"}


@router.get("/simulations/{run_id}")
def simulation(sid: str, run_id: str, request: Request) -> dict:
    desk = store(request).get(sid)
    with known("simulation"):
        return desk.sims[run_id]


@router.get("/stream")
async def stream(sid: str, request: Request) -> StreamingResponse:
    """Server-sent events: the state version and any running simulation, for up to 25 seconds."""
    desk = await run_in_threadpool(store(request).get, sid)

    async def lines():
        last = None
        for _ in range(STREAM_S * 4):
            if await request.is_disconnected():
                return
            now = {"version": desk.world.version,
                   "runs": [{"id": r["id"], "status": r["status"], "progress": r["progress"]} for r in desk.sims.values()
                            if r["status"] in ("queued", "running")]}
            if now != last:
                last = now
                yield f"event: change\ndata: {json.dumps(now)}\n\n"
            await asyncio.sleep(0.25)
        yield "event: again\ndata: {}\n\n"

    return StreamingResponse(lines(), media_type="text/event-stream", headers={"Cache-Control": "no-store"})
