import pytest

from app.api.sessions import SessionStore, UnknownSession


class Clock:
    t = 0.0

    def __call__(self):
        return self.t


class Stub:
    def __init__(self, seed=1, mode="storm"):
        self.seed, self.mode, self.version = seed, mode, 1


def store(**kw):
    kw.setdefault("factory", Stub)
    return SessionStore(**kw)


def test_ids_are_12_characters_and_distinct():
    s = store()
    ids = {s.create()[0] for _ in range(50)}
    assert len(ids) == 50 and all(len(i) == 12 for i in ids)


def test_two_sessions_never_affect_each_other():
    s = SessionStore()
    a, _ = s.create("storm")
    b, _ = s.create("storm")
    with s.use(a) as world:
        before = world.version
        world.add_warning(42, 45)
        assert world.version > before
    with s.use(b) as other:
        assert other.state()["warnings"] == []


def test_two_hours_idle_expires_and_use_keeps_it_alive():
    clock = Clock()
    s = store(clock=clock)
    sid, _ = s.create()
    clock.t = 7000
    with s.use(sid):
        pass
    clock.t = 14000
    assert s.get(sid).seed == 1
    clock.t = 14000 + 7201
    with pytest.raises(UnknownSession):
        s.get(sid)


def test_the_oldest_is_dropped_at_the_limit():
    s = store(max_sessions=3)
    ids = [s.create()[0] for _ in range(4)]
    assert len(s) == 3
    with pytest.raises(UnknownSession), s.use(ids[0]):
        pass
    assert s.get(ids[-1])
