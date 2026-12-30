"""Right, wrong and "asked again" for one reply. A wrong "no" to the arrival question is the worst error: target zero.

    cd backend && uv run python -m evals.eval_voice [--words | --no-prism] [--cases FILE] [--out FILE]

A case is {"id", "expected", and "text" or "audio" (16 kHz mono WAV, path from evals/)}. "step" is the question
being answered, "arrived" unless given. voice_spoken.json holds what Sarvam heard in 20 phone recordings.
voice_hard.json holds 42 angry, worried, indirect and misleading replies that we wrote ourselves.
--words uses our parser alone. --no-prism shows what the parser and 105B do when Prism is down.
"""
import argparse
import asyncio
import json
import sys
from datetime import date
from pathlib import Path

from app.voice import call
from app.voice.sarvam import Sarvam, SarvamError
from app.voice.turn import take_turn

EVALS = Path(__file__).resolve().parent
CASES = EVALS / "voice_cases.json"
OUTCOMES = ("right", "wrong", "asked_again")


def start_at(step: str) -> call.CallState:
    """A call that has reached this question."""
    if step == "confirm":
        return call.CallState(step=step, arrived="yes", fill="half", clean="yes")
    return call.CallState(step=step)


def outcome_of(state: call.CallState, step: str) -> str:
    if state.step == step:
        return "asked_again"
    if step == "confirm":
        return "no" if state.restarted else "yes"
    return getattr(state, step)


def load_cases(path: Path) -> list[dict]:
    return json.loads(path.read_text(encoding="utf-8"))


class _Counted:
    """Counts Prism failures, which the call would otherwise cover with word matching."""

    def __init__(self, client: Sarvam, use_prism: bool, use_105b: bool):
        self.client, self.use_prism, self.use_105b, self.failures = client, use_prism, use_105b, 0

    async def hear(self, audio: bytes) -> str:
        return await self.client.hear(audio)

    async def understand(self, state: dict, questions: dict) -> dict:
        if not self.use_prism:
            raise SarvamError("word matching only")
        try:
            return await self.client.understand(state, questions)
        except SarvamError:
            self.failures += 1
            raise

    async def converse(self, *args, **kwargs) -> dict:
        if not self.use_105b:
            raise SarvamError("word matching only")
        return await self.client.converse(*args, **kwargs)


async def run(cases: list[dict], client: Sarvam, use_prism: bool = True, use_105b: bool | None = None) -> dict:
    use_105b = use_prism if use_105b is None else use_105b
    counted = _Counted(client, use_prism, use_105b)
    labels = ["yes", "no", "unsure"]
    labels += sorted({case["expected"] for case in cases} - set(labels))
    by_expected = {label: dict.fromkeys(OUTCOMES, 0) for label in labels}
    misses, skipped, wrong_no = [], 0, []
    readers = dict.fromkeys(("prism", "parser", "105b", "nobody"), 0)
    for case in cases:
        audio = None
        if "audio" in case:
            path = EVALS / case["audio"]
            if not path.is_file() or not client.available:
                skipped += 1
                continue
            audio = path.read_bytes()
        step = case.get("step", "arrived")
        state = start_at(step)
        await take_turn(state, counted, audio=audio, text=case.get("text"))
        for reader in state.readers:
            readers[reader] += 1
        got = outcome_of(state, step)
        outcome = got if got == "asked_again" else ("right" if got == case["expected"] else "wrong")
        by_expected[case["expected"]][outcome] += 1
        heard = state.transcripts[0] if state.transcripts else ""
        row = {"id": case["id"], "heard": heard, "expected": case["expected"], "got": got, "reader": state.readers[-1] if state.readers else None}
        if step == "arrived" and got == "no" and case["expected"] != "no":
            wrong_no.append(row)
        if outcome != "right":
            misses.append(row)
    return {
        "date": date.today().isoformat(),
        "method": ", then ".join((["Prism"] if use_prism else []) + ["our parser"] + (["105B"] if use_105b else [])),
        "threshold": call.THRESHOLD,
        "cases": len(cases) - skipped,
        "skipped": skipped,
        "total": {o: sum(row[o] for row in by_expected.values()) for o in OUTCOMES},
        "by_expected": by_expected,
        "settled_by": readers,
        "wrong_no": len(wrong_no),
        "wrong_no_cases": wrong_no,
        "prism_failures": counted.failures,
        "misses": misses,
    }


async def main(argv: list[str] | None = None) -> None:
    parser = argparse.ArgumentParser()
    parser.add_argument("--words", action="store_true", help="word matching only, no network")
    parser.add_argument("--no-prism", action="store_true", help="as if Prism were down: our parser, then 105B")
    parser.add_argument("--cases", type=Path, default=CASES)
    parser.add_argument("--out", type=Path)
    args = parser.parse_args(argv)
    client = Sarvam()
    if not args.words and not client.available:
        print("SARVAM_API_KEY is empty in backend/.env: scoring our parser only.")
    result = await run(load_cases(args.cases), client, use_prism=client.available and not args.words and not args.no_prism,
                       use_105b=client.available and not args.words)
    await client.aclose()
    text = json.dumps(result, ensure_ascii=False, indent=1)
    print(text)
    if args.out:
        args.out.write_text(text, encoding="utf-8")


if __name__ == "__main__":
    sys.stdout.reconfigure(encoding="utf-8")
    asyncio.run(main())
