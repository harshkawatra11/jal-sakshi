"""Replay, restart and the tables. Set TEST_DATABASE_URL to run the same tests on PostgreSQL with PostGIS."""
import os
import time
from concurrent.futures import ThreadPoolExecutor

import pytest
from alembic import command
from alembic.config import Config
from fastapi.testclient import TestClient
from sqlalchemy import event, text

from app.api.desk import Desk
from app.db.models import Base
from app.db.store import Store
from app.engine.snapshot import DistrictState
from app.main import create_app

ROOT = os.path.dirname(os.path.dirname(os.path.dirname(__file__)))
URLS = ["sqlite", *([os.environ["TEST_DATABASE_URL"]] if os.environ.get("TEST_DATABASE_URL") else [])]


@pytest.fixture(params=URLS, ids=lambda u: u.split(":")[0].split("+")[0], scope="module")
def db(request, tmp_path_factory):
    url = request.param
    if url == "sqlite":
        url = f"sqlite:///{(tmp_path_factory.mktemp('db') / 'district.db').as_posix()}"
    config = Config(os.path.join(ROOT, "alembic.ini"))
    config.set_main_option("sqlalchemy.url", url.replace("%", "%%"))
    command.upgrade(config, "head")
    yield Store(url, create=False)
    command.downgrade(config, "base")  # a lasting test database is left empty for the next run


def busy_day(desk):
    recs = [r["id"] for r in desk.ops.recommendations() if r["kind"] == "dispatch"]
    for r in recs[:5]:
        desk.do("recommend", rec_id=r, action="approve", note="")
    desk.do("tick", hours=3)
    desk.do("report", kind="well_drop", target="biramsar", value=0.4, hours=24)
    if desk.ops.proposal:
        desk.do("recommend", rec_id=desk.ops.proposal["id"], action="approve", note="agreed")
    desk.do("answer", bill_id=desk.world.hero_bill_id, answer={"arrived": "no", "fill": "little", "confidence": 0.95})
    desk.do("observe", village_id="kanoi", source="field", share=0.5, method="", confidence=1.0)
    desk.do("missed", bill_id=next(b.id for b in desk.world.bills if desk.world._status(b) == "waiting"))
    desk.do("warn", from_h=60, to_h=64)
    desk.do("decide", bill_id=desk.world.hero_bill_id, action="hold", note="seen")
    desk.do("tick", hours=14)


def test_replaying_the_events_rebuilds_the_same_district(db):
    desk = Desk(seed=4, console=True)
    desk.keep_in(db, "replay")
    busy_day(desk)
    again = Desk.restore(db, "replay")
    assert DistrictState.of(again.ops) == DistrictState.of(desk.ops)
    assert again.world.ledger == desk.world.ledger and again.ops.log == desk.ops.log
    desk.do("tick", hours=2)
    again.store = None
    again.do("tick", hours=2)
    assert DistrictState.of(again.ops) == DistrictState.of(desk.ops), "and it carries on the same way"


def test_a_changed_event_is_noticed(db):
    desk = Desk(seed=5, console=True)
    desk.keep_in(db, "tampered")
    desk.do("tick", hours=2)
    with db.engine.begin() as raw:
        raw.execute(text("UPDATE operational_events SET command = 'plan', args = '{}' WHERE district_id = 'tampered'"))
    with pytest.raises(RuntimeError, match="differs"):
        Desk.restore(db, "tampered")


def test_every_table_is_filled_and_goes_with_its_district(db):
    desk = Desk(seed=6, console=True)
    desk.keep_in(db, "full")
    busy_day(desk)
    db.simulation("full", "run-1", "done", desk.world.version, {}, {})
    counts = db.counts()
    assert len(counts) == 15 and all(counts.values()), counts
    db.drop("full")
    with db.engine.connect() as raw:
        for table in Base.metadata.sorted_tables:
            if "district_id" in table.c:
                assert not raw.execute(table.select().where(table.c.district_id == "full")).first(), table.name


def test_a_restart_picks_the_session_up_again(db):
    with TestClient(create_app(db=db)) as first:
        made = first.post("/api/sessions", json={"console": True}).json()
        sid, rec = made["sid"], made["state"]["ops"]["recs"][0]["id"]
        before = first.post(f"/api/s/{sid}/recommendations/{rec}", json={"action": "approve"}).json()
    with TestClient(create_app(db=db)) as second:
        after = second.get(f"/api/s/{sid}").json()
        assert after["planned"] == before["planned"] and after["version"] == before["version"]
        assert second.get("/api/s/never-made").status_code == 404


def test_old_districts_are_forgotten(db):
    desk = Desk(seed=7, console=True)
    desk.keep_in(db, "old")
    with db.engine.begin() as raw:
        raw.execute(text("UPDATE districts SET used_at = :t WHERE id = 'old'"), {"t": time.time() - 3 * 3600})
    assert db.load("old") is None


def test_postgis_measures_the_same_gap_as_the_engine(db):
    if db.engine.dialect.name != "postgresql":
        pytest.skip("needs PostGIS")
    desk = Desk(seed=8, console=True)
    desk.keep_in(db, "places")
    with db.engine.connect() as raw:
        near = raw.execute(text(
            "SELECT v.id, min(ST_Distance(v.place, r.line)) FROM villages v CROSS JOIN LATERAL "
            "(SELECT line FROM road_segments ORDER BY line <-> v.place LIMIT 5) r WHERE v.district_id = 'places' GROUP BY v.id"
        )).all()
    assert len(near) == 22
    # the engine measures to the nearest mapped point of a road, PostGIS to the road itself
    assert all(d <= desk.world.geo.gap_m[v] * 1.01 + 1 for v, d in near)


def test_many_visitors_can_write_at_the_same_moment(db):
    """A room full of people opening the console must not lock each other out."""
    impatient = db.engine.dialect.name == "sqlite"

    def no_waiting(raw, _, __):  # any clash inside SQLite fails at once, so only our own queue can prevent it
        raw.execute("PRAGMA busy_timeout=0")

    if impatient:
        event.listen(db.engine, "checkout", no_waiting)

    def visit(i):
        desk, sid = Desk(seed=20 + i, console=True), f"crowd-{i}"
        desk.keep_in(db, sid)
        for n in range(2):
            desk.do("tick", hours=1)
            db.simulation(sid, f"run-{i}-{n}", "running", 1, {})
            db.simulation(sid, f"run-{i}-{n}", "done", 1, {}, {})
        db.drop(sid)
        return desk.seq

    try:
        with ThreadPoolExecutor(8) as pool:
            assert list(pool.map(visit, range(8))) == [2] * 8
    finally:
        if impatient:
            event.remove(db.engine, "checkout", no_waiting)
            db.engine.dispose()
