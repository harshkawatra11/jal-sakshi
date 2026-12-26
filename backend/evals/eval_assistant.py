"""Typed questions for the engineer's assistant, on the opening scenario (seed 1, plan made).

    cd backend && uv run python -m evals.eval_assistant [--templates] [--out FILE]

"right" means the expected tool, the question's language and the expected words are all in the reply.
"""
import argparse
import asyncio
import json
import statistics
import sys
import time
from datetime import date
from pathlib import Path

from app.engine.world import World
from app.voice.assistant import ask, language, respond, snapshot
from app.voice.sarvam import Sarvam

CASES = Path(__file__).resolve().parent / "assistant_cases.json"


async def run(cases: list[dict], snap: dict, client: Sarvam) -> dict:
    rows = []
    for case in cases:
        start = time.perf_counter()
        out = await respond(snap, client, case["text"])
        ok = (
            out["tool"] == case["tool"]
            and language(out["answer"]) == case["lang"]
            and all(word in out["answer"] for word in case["must"])
        )
        rows.append({
            "id": case["id"], "question": case["text"], "answer": out["answer"], "tool": out["tool"],
            "source": out["source"], "right": ok, "seconds": round(time.perf_counter() - start, 2),
        })  # fmt: skip
    return {
        "date": date.today().isoformat(),
        "model": "sarvam-105b-conversations" if client.available else "templates only",
        "cases": len(rows),
        "right": sum(r["right"] for r in rows),
        "picked_by_model": sum(r["source"].startswith("model") for r in rows),
        "rows": rows,
    }


async def spoken_turns(snap: dict, client: Sarvam, texts: list[str]) -> dict:
    """A whole turn as the engineer meets it: hear, find, speak."""
    seconds, turns = [], []
    for text in texts:
        wav = await client.speak(text, language="en-IN" if language(text) == "en" else "hi-IN", sample_rate=16000)
        start = time.perf_counter()
        out = await ask(snap, client, audio=wav)
        seconds.append(round(time.perf_counter() - start, 2))
        turns.append({"said": text, "heard": out["question"], "answer": out["answer"], "spoke": bool(out["audio"])})
    return {"seconds": seconds, "median": statistics.median(seconds), "max": max(seconds), "turns": turns}


async def main(argv: list[str] | None = None) -> None:
    parser = argparse.ArgumentParser()
    parser.add_argument("--templates", action="store_true", help="no network")
    parser.add_argument("--out", type=Path)
    args = parser.parse_args(argv)
    world = World(1)
    world.make_plan()
    snap = snapshot(world)
    client = Sarvam(api_key="") if args.templates else Sarvam()
    cases = json.loads(CASES.read_text(encoding="utf-8"))
    result = await run(cases, snap, client)
    if client.available:
        picks = {"q01", "q03", "q07", "q11", "q14", "q19"}
        result["spoken"] = await spoken_turns(snap, client, [c["text"] for c in cases if c["id"] in picks])
    await client.aclose()
    text = json.dumps(result, ensure_ascii=False, indent=1)
    print(text)
    if args.out:
        args.out.write_text(text, encoding="utf-8")


if __name__ == "__main__":
    sys.stdout.reconfigure(encoding="utf-8")
    asyncio.run(main())
