"""Demo sessions held in memory: one World and one lock each. Dropping one only costs a visitor their demo."""
import secrets
import threading
import time
from contextlib import contextmanager

from app.engine.world import World

TTL_S = 2 * 3600
MAX_SESSIONS = 300


class UnknownSession(KeyError):
    """No such session: never created, expired or dropped."""


class SessionStore:
    def __init__(self, factory=World, ttl_s: float = TTL_S, max_sessions: int = MAX_SESSIONS, clock=time.monotonic,
                 load=None):
        self._factory, self._ttl, self._max, self._clock = factory, ttl_s, max_sessions, clock
        self._items: dict[str, list] = {}  # sid -> [world, lock, last used], least recently used first
        self._guard = threading.Lock()
        self._load, self._loading = load, threading.Lock()

    def __len__(self) -> int:
        return len(self._items)

    def create(self, mode: str = "storm", seed: int = 1, **more):
        """(sid, world). The sid is 12 characters. The same seed opens the same demo."""
        world = self._factory(seed=seed, mode=mode, **more)
        with self._guard:
            self._sweep()
            sid = secrets.token_urlsafe(9)
            self._put(sid, world)
        return sid, world

    def _put(self, sid: str, world) -> None:
        while len(self._items) >= self._max:
            del self._items[next(iter(self._items))]
        self._items[sid] = [world, threading.RLock(), self._clock()]

    def _sweep(self) -> None:
        cutoff = self._clock() - self._ttl
        for sid in [s for s, item in self._items.items() if item[2] < cutoff]:
            del self._items[sid]

    def _item(self, sid: str) -> list:
        """A session this process no longer holds is rebuilt from the database, if it is still there."""
        try:
            return self._held(sid)
        except UnknownSession:
            if self._load is None:
                raise
        with self._loading:
            with self._guard:
                missing = sid not in self._items
            if missing and (world := self._load(sid)) is not None:
                with self._guard:
                    self._put(sid, world)
        return self._held(sid)

    def _held(self, sid: str) -> list:
        with self._guard:
            self._sweep()
            if sid not in self._items:
                raise UnknownSession(sid)
            item = self._items.pop(sid)
            item[2] = self._clock()
            self._items[sid] = item  # moved to the recently used end
            return item

    def get(self, sid: str):
        return self._item(sid)[0]

    @contextmanager
    def use(self, sid: str):
        """Hold the session's lock while reading or changing its world."""
        world, lock, _ = self._item(sid)
        with lock:
            yield world
