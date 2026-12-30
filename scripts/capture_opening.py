"""Writes the opening district the console paints while the service makes a real one.

Run from backend/ after any change to the engine: uv run python ../scripts/capture_opening.py
A test compares the file with the engine, so an old copy cannot be published unnoticed.
"""
import json
import sys
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
sys.path.insert(0, str(ROOT / "backend"))

from app.api.desk import Desk

FILE = ROOT / "web" / "src" / "lib" / "captured" / "opening.json"

if __name__ == "__main__":
    FILE.write_text(json.dumps(Desk(console=True).view(), ensure_ascii=False, separators=(",", ":")), encoding="utf-8", newline="\n")
    print(f"{FILE.name}: {FILE.stat().st_size // 1024} KB")
