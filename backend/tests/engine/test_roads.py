import heapq
import json
import random
from pathlib import Path

import pytest

from app.engine.geo import geo
from app.engine.roads import CLOSE_AT, EXPOSED, SPEED, Roads

DATA = Path(__file__).parents[2] / "data"


def toy():
    """A short sand track from 0 to 2 through 1, and a longer trunk road round through 3, 4, 5."""
    nodes = [[27.0, 70.0], [27.0, 70.05], [27.0, 70.10], [27.15, 70.0], [27.15, 70.05], [27.15, 70.10]]

    def edge(u, v, cls):
        from app.engine.roads import metres

        return [u, v, metres(nodes[u], nodes[v]), cls, [nodes[u], nodes[v]]]

    edges = [edge(0, 1, "track"), edge(1, 2, "track"), edge(0, 3, "trunk"), edge(3, 4, "trunk"),
             edge(4, 5, "trunk"), edge(5, 2, "trunk")]
    return Roads({"nodes": nodes, "edges": edges})


def test_dust_changes_the_route():
    r = toy()
    calm, dusty = r.route(0, 2), r.route(0, 2, risk=0.5, weight=8)
    assert calm.path != dusty.path and dusty.km > calm.km
    assert dusty.max_risk == pytest.approx(0.5 * EXPOSED["trunk"])


def test_closing_the_only_track_returns_none():
    r = Roads({"nodes": [[27.0, 70.0], [27.0, 70.01]],
               "edges": [[0, 1, 990, "track", [[27.0, 70.0], [27.0, 70.01]]]]})
    assert r.route(0, 1) is not None
    assert r.route(0, 1, risk=CLOSE_AT) is None


def test_same_start_and_end():
    r = toy()
    out = r.route(2, 2)
    assert out.km == 0 and out.path == [r.nodes[2]]


def dijkstra(r, a, b):
    best, heap = {a: 0.0}, [(0.0, a)]
    while heap:
        g, n = heapq.heappop(heap)
        if n == b:
            return g
        if g > best[n]:
            continue
        for m, dist, cls, _ in r.adj[n]:
            new = g + dist / 1000 / SPEED[cls] * 60
            if new < best.get(m, float("inf")):
                best[m] = new
                heapq.heappush(heap, (new, m))
    return None


def test_a_star_matches_dijkstra_on_the_real_graph():
    r = Roads(json.loads((DATA / "roads.json").read_text(encoding="utf-8")))
    rng = random.Random(3)
    for _ in range(30):
        a, b = rng.sample(range(len(r.nodes)), 2)
        assert r.route(a, b).minutes == pytest.approx(dijkstra(r, a, b), abs=1e-6)


def test_baramsar_to_lanela_exists():
    g = geo()
    route = g.route("biramsar", "lanela")
    assert route and 5 < route.km < 60


def test_place_nodes_are_found_once():
    g = geo()
    assert len(g.node) == 27  # 22 villages, 3 wells, the office and the off-road village
    assert g.gap_m["nibhiya"] == pytest.approx(1420, abs=30)
    assert max(v for k, v in g.gap_m.items() if k != "nibhiya") < 300
