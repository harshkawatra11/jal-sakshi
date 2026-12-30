"""Road graph and A* on minutes. Speeds and dust exposure by road class are assumptions."""
import heapq
from collections import defaultdict
from math import asin, cos, radians, sin, sqrt

from .types import Route

SPEED = {"trunk": 60, "secondary": 50, "tertiary": 40, "unclassified": 30, "residential": 20, "track": 15}  # km/h
EXPOSED = {"trunk": 0.4, "secondary": 0.6, "tertiary": 0.8, "unclassified": 1.0, "residential": 0.5, "track": 1.6}
UNPAVED = ("track", "unclassified")
CLOSE_AT = 0.6  # from this storm level up, unpaved classes are treated as closed
VMAX = max(SPEED.values())


def metres(a, b) -> float:
    la1, lo1, la2, lo2 = map(radians, (a[0], a[1], b[0], b[1]))
    h = sin((la2 - la1) / 2) ** 2 + cos(la1) * cos(la2) * sin((lo2 - lo1) / 2) ** 2
    return 2 * 6371000 * asin(sqrt(h))


class Roads:
    def __init__(self, data: dict):
        self.nodes = [tuple(n) for n in data["nodes"]]
        self.adj = defaultdict(list)
        for u, v, m, cls, geom in data["edges"]:
            self.adj[u].append((v, m, cls, geom))
            self.adj[v].append((u, m, cls, geom[::-1]))

    def nearest(self, lat: float, lon: float) -> int:
        return min(range(len(self.nodes)), key=lambda i: metres(self.nodes[i], (lat, lon)))

    def route(self, a: int, b: int, risk: float = 0.0, weight: float = 3.0, closed=frozenset()) -> Route | None:
        """A* on minutes, with dusty roads costing more. None when no open road exists. closed holds road
        pieces as (node, node) pairs, lower number first."""
        found = self._search(a, b, risk, weight, closed)
        return found and found[0]

    def pieces(self, a: int, b: int, closed=frozenset()) -> list[tuple[int, int]]:
        """The road pieces a calm trip uses, in order."""
        found = self._search(a, b, 0.0, 3.0, closed)
        return found[1] if found else []

    def _search(self, a, b, risk, weight, closed):
        goal = self.nodes[b]

        def h(n):
            return metres(self.nodes[n], goal) / 1000 / VMAX * 60

        best, came, heap, done = {a: 0.0}, {}, [(h(a), a)], set()
        while heap:
            _, n = heapq.heappop(heap)
            if n in done:
                continue
            if n == b:
                break
            done.add(n)
            for m, dist, cls, geom in self.adj[n]:
                if risk >= CLOSE_AT and cls in UNPAVED:
                    continue
                if closed and (min(n, m), max(n, m)) in closed:
                    continue
                mins = dist / 1000 / SPEED[cls] * 60
                g = best[n] + mins * (1 + weight * risk * EXPOSED[cls])
                if g < best.get(m, float("inf")):
                    best[m] = g
                    came[m] = (n, dist, cls, geom)
                    heapq.heappush(heap, (g + h(m), m))
        if b != a and b not in came:
            return None
        legs, used, km, minutes, worst, n = [], [], 0.0, 0.0, 0.0, b
        while n != a:
            p, dist, cls, geom = came[n]
            legs.append(geom)
            used.append((min(n, p), max(n, p)))
            km += dist / 1000
            minutes += dist / 1000 / SPEED[cls] * 60
            worst = max(worst, min(1.0, risk * EXPOSED[cls]))
            n = p
        path = []
        for geom in reversed(legs):
            path.extend(tuple(q) for q in (geom[1:] if path else geom))
        return Route(minutes, km, worst, path or [self.nodes[a]]), used[::-1]
