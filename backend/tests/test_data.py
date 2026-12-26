"""The committed data is what the product claims it is."""
import csv
import json
import re
from pathlib import Path

DATA = Path(__file__).parent.parent / "data"
DUST = re.compile(r"\s[-+]?(?:VC|BL|DR)?(?:DU|DS|SS|SA)\b")


def load(name):
    return json.loads((DATA / name).read_text(encoding="utf-8"))


def test_places():
    p = load("places.json")
    assert (len(p["villages"]), len(p["wells"])) == (22, 3)
    ids = [x["id"] for x in p["villages"] + p["wells"]]
    assert len(set(ids)) == 25
    assert all(v["name_hi"] for v in p["villages"])


def test_every_place_is_near_a_road_node():
    p, roads = load("places.json"), load("roads.json")
    for spot in [p["office"], *p["wells"], *p["villages"]]:
        gap = min(((n[0] - spot["lat"]) * 111) ** 2 + ((n[1] - spot["lon"]) * 99) ** 2 for n in roads["nodes"]) ** 0.5
        assert gap < 0.3, (spot["name"], round(gap, 2))


def test_edges_join_their_nodes():
    roads = load("roads.json")
    for u, v, m, _, line in roads["edges"]:
        assert line[0] == roads["nodes"][u] and line[-1] == roads["nodes"][v] and m > 0


def test_30_may_is_the_gust_peak_of_the_replay_week():
    w = load("weather_storm.json")
    week = [(g, t) for g, t in zip(w["wind_gusts_10m"], w["time"], strict=True) if "2026-05-27" <= t < "2026-06-03"]
    assert max(week)[1].startswith("2026-05-30")


def test_airport_reports_enough_dust_days():
    days = {}
    with open(DATA / "metar_jsm.csv", encoding="utf-8") as f:
        for r in csv.DictReader(f):
            days.setdefault(r["valid"][:10], False)
            days[r["valid"][:10]] |= bool(DUST.search(r["metar"]))
    count = {y: sum(d for k, d in days.items() if k.startswith(y)) for y in ("2023", "2024")}
    assert count["2023"] >= 14 and count["2024"] >= 15, count
