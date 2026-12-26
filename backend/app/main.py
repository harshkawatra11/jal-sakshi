"""JAL SAKSHI service. Run one instance only: sessions live in memory."""
import logging
import os
from contextlib import asynccontextmanager

from fastapi import FastAPI, Request
from fastapi.exceptions import RequestValidationError
from fastapi.responses import JSONResponse
from starlette.concurrency import run_in_threadpool
from starlette.exceptions import HTTPException
from starlette.middleware.cors import CORSMiddleware
from starlette.middleware.gzip import GZipMiddleware

from app.api.desk import Desk, VoiceBudget
from app.api.routes import router
from app.api.sessions import SessionStore, UnknownSession
from app.voice.sarvam import Sarvam

log = logging.getLogger("jal-sakshi")


def _plain(status: int, error: str, message: str) -> JSONResponse:
    return JSONResponse({"error": error, "message": message}, status)


def create_app(voice: Sarvam | None = None, origins: list[str] | None = None, daily_max: int | None = None) -> FastAPI:
    @asynccontextmanager
    async def lifespan(app: FastAPI):
        await run_in_threadpool(Desk)  # loads roads and weather before the first visitor
        yield
        await app.state.voice.aclose()

    app = FastAPI(title="JAL SAKSHI", version="1.0", lifespan=lifespan)
    app.state.store = SessionStore(factory=Desk)
    app.state.voice = voice or Sarvam()
    app.state.budget = VoiceBudget(int(os.environ.get("VOICE_DAILY_MAX", "600")) if daily_max is None else daily_max)
    if origins is None:
        origins = [o.strip() for o in os.environ.get("WEB_ORIGIN", "http://localhost:3000").split(",") if o.strip()]
    app.add_middleware(GZipMiddleware, minimum_size=1000)
    app.add_middleware(
        CORSMiddleware, allow_origins=origins, allow_methods=["GET", "POST", "DELETE"], allow_headers=["content-type"]
    )
    app.include_router(router)

    @app.exception_handler(UnknownSession)
    async def gone(request: Request, err: UnknownSession):
        return _plain(404, "session", "This session has ended. A new one will start.")

    @app.exception_handler(HTTPException)
    async def refused(request: Request, err: HTTPException):
        if isinstance(err.detail, dict):
            return JSONResponse(err.detail, err.status_code)
        return _plain(err.status_code, "error", str(err.detail))

    @app.exception_handler(RequestValidationError)
    async def invalid(request: Request, err: RequestValidationError):
        where = ", ".join(str(e["loc"][-1]) for e in err.errors())
        return _plain(422, "invalid", f"Please check: {where}.")

    @app.exception_handler(Exception)
    async def broken(request: Request, err: Exception):
        log.exception("unhandled error on %s", request.url.path)
        return _plain(500, "server", "Something went wrong on our side. Try again.")

    return app


app = create_app()
