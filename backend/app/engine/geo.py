"""Places and roads, loaded once per process. Nearest road nodes and calm routes are computed once."""
import json
from functools import cache, lru_cache
from pathlib import Path

from .roads import Roads, metres
from .types import Route

DATA = Path(__file__).parents[2] / "data"


class Geo:
    def __init__(self):
        self.places = json.loads((DATA / "places.json").read_text(encoding="utf-8"))
        raw = json.loads((DATA / "roads.json").read_text(encoding="utf-8"))
        self.roads = Roads(raw)
        shape = [q for edge in raw["edges"] for q in edge[4]]
        spots = [self.places["office"], *self.places["wells"], *self.places["villages"], self.places["off_road"]]
        self.node = {s["id"]: self.roads.nearest(s["lat"], s["lon"]) for s in spots}
        # distance to the nearest mapped road itself, not just to a junction
        self.gap_m = {s["id"]: min(metres((s["lat"], s["lon"]), q) for q in shape) for s in spots}
        self.route = lru_cache(maxsize=4096)(self._route)
        self.pieces = lru_cache(maxsize=1024)(self._pieces)

    def _route(self, start: str, end: str, risk: float = 0.0, closed: frozenset = frozenset()) -> Route | None:
        """Between two place ids. Routes are shared between sessions, so callers must not change them."""
        return self.roads.route(self.node[start], self.node[end], risk, closed=closed)

    def _pieces(self, start: str, end: str, closed: frozenset = frozenset()) -> list[tuple[int, int]]:
        return self.roads.pieces(self.node[start], self.node[end], closed)


@cache
def geo() -> Geo:
    return Geo()
