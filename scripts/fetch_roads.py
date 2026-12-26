"""Road graph around Jaisalmer from OpenStreetMap, reduced to junctions. Run after fetch_places.py."""
import json
from collections import defaultdict
from itertools import pairwise

from common import DATA, OVERPASS, get, metres, save

Q = ('[out:json][timeout:50];way["highway"~"^(trunk|primary|secondary|tertiary|unclassified|residential|track|road)'
     '(_link)?$"](26.75,70.30,27.45,71.05);out tags geom;')
SAME = {"primary": "trunk", "road": "unclassified"}


def largest_piece(adj: dict) -> set:
    seen, best = set(), set()
    for start in adj:
        if start in seen:
            continue
        piece, stack = {start}, [start]
        while stack:
            for n in adj[stack.pop()]:
                if n not in piece:
                    piece.add(n)
                    stack.append(n)
        seen |= piece
        best = max(best, piece, key=len)
    return best


def main() -> None:
    adj: dict = defaultdict(dict)
    ways = json.loads(get(OVERPASS, {"data": Q}))["elements"]
    for w in ways:
        cls = w["tags"]["highway"].removesuffix("_link")
        cls = SAME.get(cls, cls)
        pts = [(round(p["lat"], 6), round(p["lon"], 6)) for p in w["geometry"]]
        for a, b in pairwise(pts):
            if a != b:
                adj[a][b] = adj[b][a] = (metres(a, b), cls)
    keep = largest_piece(adj)
    places = json.loads((DATA / "places.json").read_text(encoding="utf-8"))
    spots = [places["office"], *places["wells"], *places["villages"]]
    pinned = {min(keep, key=lambda n: metres(n, (p["lat"], p["lon"]))) for p in spots}

    def joint(n) -> bool:
        """Keep junctions, dead ends, points where the road class changes, and points beside a place."""
        return n in pinned or len(adj[n]) != 2 or len({cls for _, cls in adj[n].values()}) > 1

    nodes = sorted(n for n in keep if joint(n))
    index = {n: i for i, n in enumerate(nodes)}
    edges, done = [], set()
    for start in nodes:
        for first in adj[start]:
            if (start, first) in done:
                continue
            prev, cur, line, total = start, first, [start, first], adj[start][first][0]
            cls = adj[start][first][1]
            while cur not in index:
                nxt = next(n for n in adj[cur] if n != prev)
                total += adj[cur][nxt][0]
                prev, cur = cur, nxt
                line.append(cur)
            done |= {(start, first), (cur, prev)}
            if cur != start:
                edges.append([index[start], index[cur], round(total, 1), cls, [list(p) for p in line]])
    save("roads.json", {"raw_points": len(adj), "connected_points": len(keep), "ways": len(ways),
                        "nodes": [list(n) for n in nodes], "edges": edges})
    print("ways", len(ways), "points", len(adj), "connected", len(keep), "nodes", len(nodes), "edges", len(edges),
          "km", round(sum(e[2] for e in edges) / 1000))


if __name__ == "__main__":
    main()
