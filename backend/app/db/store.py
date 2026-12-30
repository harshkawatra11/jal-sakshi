"""Writes each command and what it produced, and rebuilds a district from its commands."""
import json
import logging
import os
import threading
import time
from contextlib import contextmanager, nullcontext
from functools import cache

from sqlalchemy import create_engine, delete, event, func, insert, select, update
from sqlalchemy.engine import Engine
from sqlalchemy.pool import StaticPool

from app.engine.forecast import risk_score
from app.engine.geo import DATA
from app.engine.snapshot import DistrictState

from .models import (
    AllocationPlan,
    Approval,
    Base,
    DeliveryTask,
    DemandForecast,
    District,
    Observation,
    OperationalEvent,
    RoadSegment,
    SimulationRun,
    TankerRow,
    TripEvent,
    VerificationRecord,
    VillageRow,
    WaterSource,
    WaterStateEstimate,
)

log = logging.getLogger("jal-sakshi")
TTL_S = 2 * 3600


def connect(url: str) -> Engine:
    if url.startswith("sqlite"):
        memory = url in ("sqlite://", "sqlite:///:memory:")
        extra = {"poolclass": StaticPool} if memory else {}
        engine = create_engine(url, connect_args={"check_same_thread": False, "timeout": 10}, **extra)

        @event.listens_for(engine, "connect")
        def _pragmas(raw, _):
            raw.execute("PRAGMA foreign_keys=ON")
            raw.execute("PRAGMA journal_mode=WAL")
            raw.execute("PRAGMA synchronous=OFF")  # the live file is temporary anyway

        return engine
    return create_engine(url, pool_pre_ping=True)


@cache
def _roads() -> list[dict]:
    edges = json.loads((DATA / "roads.json").read_text(encoding="utf-8"))["edges"]
    return [{"id": i, "from_node": u, "to_node": v, "metres": m, "road_class": cls, "shape": shape}
            for i, (u, v, m, cls, shape) in enumerate(edges, 1)]


class Store:
    def __init__(self, url: str | None = None, create: bool = True):
        self.engine = connect(url or os.environ.get("DATABASE_URL", "sqlite://"))
        if create:  # a temporary file has no history to migrate; a lasting database is set up by Alembic
            Base.metadata.create_all(self.engine)
        # SQLite takes one writer at a time and refuses the rest, so writers queue here. PostgreSQL needs no queue.
        self._queue = threading.Lock() if self.engine.dialect.name == "sqlite" else nullcontext()
        with self._write() as db:
            if not db.scalar(select(func.count()).select_from(RoadSegment)):
                db.execute(insert(RoadSegment), _roads())

    # writing

    @contextmanager
    def _write(self):
        with self._queue, self.engine.begin() as db:
            yield db

    def open(self, sid: str, ops) -> None:
        w = ops.world
        ops._forecasts()  # worked out first, so nobody in the queue waits for it
        with self._write() as db:
            db.execute(delete(District).where(District.used_at < time.time() - TTL_S))
            db.execute(insert(District).values(
                id=sid, name="Jaisalmer", mode=w.mode, seed=w.seed, opened_day=w.opened[0], opened_h=w.opened[1],
                weather=w.live_weather, used_at=time.time(), state_version=w.version))
            db.execute(insert(VillageRow), [
                {"district_id": sid, "id": v.id, "name": v.name, "lat": v.lat, "lon": v.lon, "people": v.people,
                 "animals": v.animals, "capacity_l": v.capacity_l, "local_share": v.local_share}
                for v in w.villages.values()])
            db.execute(insert(WaterSource), [
                {"district_id": sid, "id": x.id, "name": x.name, "lat": x.lat, "lon": x.lon, "safe_l_day": x.safe_l_day}
                for x in w.wells.values()])
            db.execute(insert(TankerRow), [
                {"district_id": sid, "id": t.id, "reg": t.reg, "litres": t.litres} for t in w.tankers.values()])
            ops.written = {}
            self._results(db, sid, ops)

    def record(self, sid: str, ops, seq: int, command: str, args: dict) -> None:
        w = ops.world
        ops._forecasts()  # worked out first, so nobody in the queue waits for it
        with self._write() as db:
            db.execute(insert(OperationalEvent).values(
                district_id=sid, seq=seq, command=command, args=args, at_h=w.now_h, state_version=w.version,
                check=DistrictState.of(ops).fingerprint()))
            db.execute(update(District).where(District.id == sid).values(used_at=time.time(), state_version=w.version))
            self._results(db, sid, ops)

    def _results(self, db, sid: str, ops) -> None:
        """Everything produced since the last write."""
        w, seen = ops.world, ops.written

        def new(name, rows):
            start = seen.get(name, 0)
            seen[name] = len(rows)
            return rows[start:]

        def put(table, rows):
            if rows:
                db.execute(insert(table), [{"district_id": sid, **r} for r in rows])

        put(Observation, [{k: r[k] for k in ("id", "village_id", "source", "method", "share", "sd_l", "at_h",
                                             "confidence", "used", "simulated")} for r in new("readings", ops.readings)])
        plans = new("plans", ops.plans)
        put(AllocationPlan, [
            {"version": p["version"], "at_h": p["at_h"], "why": p["why"], "made_by": p["by"], "scope": p["scope"],
             "objective": p["objective"], "short": p["short"], "changes": p["changes"]} for p in plans])
        if plans:
            made = {p["version"] for p in plans}
            put(DeliveryTask, [
                {"id": t.id, "plan_version": t.version, "well_id": t.well_id, "village_id": t.village_id,
                 "tanker_id": t.tanker_id, "depart_h": t.depart_h, "arrive_h": t.arrive_h, "litres": t.litres,
                 "reason": t.reason} for t in w.planned if t.version in made])
        put(TripEvent, [{"trip_id": d["id"], "kind": "back", "at_h": d["back_h"], "detail": d}
                        for d in new("done", ops.done)])
        put(TripEvent, [{"trip_id": d["id"], "kind": "lost", "at_h": d["at_h"], "detail": d} for d in new("lost", w.lost)])
        put(Approval, [{"action": r["action"], "what": r["what"], "note": r["note"], "decided_by": r["by"],
                        "level": r["level"], "at_h": r["at_h"]} for r in new("log", ops.log)])
        start = seen.get("ledger", 0)
        put(VerificationRecord, [
            {"seq": start + i, "kind": e["kind"], "body": e["body"], "prev": e["prev"], "hash": e["hash"]}
            for i, e in enumerate(new("ledger", w.ledger))])
        stamp = round(w.now_h, 2), w.plan_version, len(ops.readings)
        if seen.get("stamp") != stamp:
            seen["stamp"] = stamp
            firm = ops._forecasts()[0]
            put(WaterStateEstimate, [
                {"village_id": v.id, "state_version": w.version, "at_h": w.now_h, "level_l": v.level_l,
                 "level_sd": v.level_sd, "learned": v.learned} for v in w.villages.values()])
            rows = []
            for v in w.villages.values():
                s = firm.summary(v.id)
                rows.append({"village_id": v.id, "state_version": w.version, "at_h": w.now_h,
                             "use_l_day": ops.use_l_day(v), "risk": risk_score(s["low_share_24h"], v, ops._biggest)}
                            | {k: s[k] for k in ("hours_to_reserve", "p_reserve_24h", "p_dry_48h", "unmet_72h_l")})
            put(DemandForecast, rows)

    def simulation(self, sid: str, run_id: str, status: str, version: int, setting: dict, result=None) -> None:
        with self._write() as db:
            if not db.scalar(select(District.id).where(District.id == sid)):
                return
            if db.scalar(select(SimulationRun.id).where(SimulationRun.id == run_id)):
                db.execute(update(SimulationRun).where(SimulationRun.id == run_id).values(status=status, result=result))
            else:
                db.execute(insert(SimulationRun).values(id=run_id, district_id=sid, status=status, state_version=version,
                                                        setting=setting, result=result))

    # reading

    def load(self, sid: str) -> tuple[dict, list[dict]] | None:
        """How the district opened and every command since, or None."""
        with self.engine.connect() as db:
            row = db.execute(select(District.__table__).where(District.id == sid)).mappings().first()
            if row is None or row["used_at"] < time.time() - TTL_S:
                return None
            events = db.execute(
                select(OperationalEvent.__table__).where(OperationalEvent.district_id == sid)
                .order_by(OperationalEvent.seq)).mappings().all()
            return dict(row), [dict(e) for e in events]

    def drop(self, sid: str) -> None:
        with self._write() as db:
            db.execute(delete(District).where(District.id == sid))

    def counts(self) -> dict[str, int]:
        with self.engine.connect() as db:
            return {t.name: db.scalar(select(func.count()).select_from(t)) for t in Base.metadata.sorted_tables}
