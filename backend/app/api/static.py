"""Things that never change while the service runs: roads for the map, and what the method page states."""
import gzip
import json
from functools import cache

from app.engine import allocate, checks, forecast, lab, ops, plan, replan, tank, world
from app.engine.geo import DATA
from app.engine.roads import CLOSE_AT, SPEED


@cache
def roads_geojson() -> bytes:
    edges = json.loads((DATA / "roads.json").read_text(encoding="utf-8"))["edges"]
    features = [
        {
            "type": "Feature",
            "properties": {"class": cls},
            "geometry": {"type": "LineString", "coordinates": [[round(lon, 5), round(lat, 5)] for lat, lon in shape]},
        }
        for _, _, _, cls, shape in edges
    ]
    return json.dumps({"type": "FeatureCollection", "features": features}, separators=(",", ":")).encode()


@cache
def roads_packed() -> bytes:
    """Compressed once, not for every visitor."""
    return gzip.compress(roads_geojson(), 9, mtime=0)


def _row(name: str, value, unit: str, basis: str) -> dict:
    return {"name": name, "value": value, "unit": unit, "basis": basis}


@cache
def method() -> dict:
    """Assumptions are read from the code that uses them, so this page cannot drift from the engine."""
    path = DATA / "eval.json"
    return {
        "assumptions": [
            _row("Water per person", tank.PEOPLE_LPCD, "litres a day", "Jal Jeevan Mission service level"),
            _row("Water per animal", tank.ANIMAL_LPD, "litres a day", "assumed"),
            _row("Error in daily use", tank.DEMAND_ERR, "share", "assumed"),
            _row("Error in a spoken level", tank.CALL_ERR, "share of the tank", "assumed"),
            _row("Error in a load no resident confirmed", world.UNHEARD_ERR, "share of the load", "assumed"),
            _row("Demand met by pipes and local sources", list(world.LOCAL_SHARE), "share", "simulated"),
            _row("Tankers", world.TANKERS, "vehicles", "simulated"),
            _row("Tanker size", world.TANKER_L, "litres", "assumed"),
            _row("Daily limit by well", list(world.SAFE_L_DAY.values()), "litres", "assumed"),
            _row("Working day", [plan.DAY_START, plan.DAY_END], "hour", "assumed"),
            _row("Filling, and emptying", round(plan.FILL_H * 60), "minutes each", "assumed"),
            _row("Days planned ahead", allocate.DAYS, "days", "design choice"),
            _row("Drinking reserve", allocate.RESERVE_H, "hours of use", "design choice"),
            _row("Tankers filling at one well at once", allocate.FILL_POINTS, "vehicles", "assumed"),
            _row("Error by source of a reading", {k: v[0] for k, v in ops.SOURCES.items()}, "share of the tank", "assumed"),
            _row("Doubt on a planned load", forecast.LOAD_ERR, "share of the load", "assumed"),
            _row("Longest move made without asking", replan.AUTO_SHIFT_MIN, "minutes", "design choice"),
            _row("Speed by road class", SPEED, "km an hour", "assumed"),
            _row("Hourly storm level that closes roads", CLOSE_AT, "0 to 1", "assumed"),
            _row("Lowest confidence that counts as an answer", checks.CONFIDENT, "0 to 1", "assumed"),
            _row("Call attempts on one bill", checks.MAX_ATTEMPTS, "calls", "design choice"),
            _row("Simulated calls that are completed", lab.COMPLETION, "share", "study with human callers"),
            _row("Simulated answers that are wrong", lab.WRONG, "share", "assumed"),
            _row("Hours in which a village is called", [ops.CALL_FROM, ops.CALL_TO], "hour", "assumed"),
        ],
        "results": json.loads(path.read_text(encoding="utf-8")) if path.exists() else {},
    }
