"""Shared helpers for the one-time data downloads. Results are committed in backend/data."""
import json
import urllib.parse
import urllib.request
from math import asin, cos, radians, sin, sqrt
from pathlib import Path

DATA = Path(__file__).resolve().parent.parent / "backend" / "data"
HEADERS = {"User-Agent": "jal-sakshi-data/1.0"}
OVERPASS = "https://overpass-api.de/api/interpreter"


def get(url: str, form: dict | None = None, timeout: int = 70) -> bytes:
    body = urllib.parse.urlencode(form).encode() if form else None
    return urllib.request.urlopen(urllib.request.Request(url, data=body, headers=HEADERS), timeout=timeout).read()


def save(name: str, value, indent: int | None = None) -> None:
    DATA.mkdir(parents=True, exist_ok=True)
    sep = None if indent else (",", ":")
    (DATA / name).write_text(json.dumps(value, ensure_ascii=False, indent=indent, separators=sep), encoding="utf-8")


def metres(a, b) -> float:
    la1, lo1, la2, lo2 = map(radians, (a[0], a[1], b[0], b[1]))
    h = sin((la2 - la1) / 2) ** 2 + cos(la1) * cos(la2) * sin((lo2 - lo1) / 2) ** 2
    return 2 * 6371000 * asin(sqrt(h))
