"""Which order of the three readers is best? Each reply is read by all three once, then every order is played offline.

    cd backend && uv run python -m evals.eval_orders [--out FILE]

A reader that settles nothing passes the reply on. "agree" also asks the last reader to match one of the others.
"""
import argparse
import asyncio
import json
import time
from itertools import permutations
from pathlib import Path

from app.voice import call
from app.voice.keywords import fill_level, not_an_answer, says_unsure, yes_no
from app.voice.sarvam import Sarvam, SarvamError
from app.voice.turn import ask_105b, understand

HERE = Path(__file__).resolve().parent
SETS = ("cases", "spoken", "hard", "fresh")


async def patiently(ask):
    """A busy service is waited for, so a rate limit is never scored as a bad reading."""
    for wait in (0, 3, 8, 20, 30):
        await asyncio.sleep(wait)
        t = time.perf_counter()
        try:
            got = await ask()
        except SarvamError:
            continue
        if got is not None:
            return got, time.perf_counter() - t
    raise RuntimeError("Sarvam did not answer, so there is no result")


async def views(client: Sarvam, case: dict, gate: asyncio.Semaphore) -> dict:
    step, text = case.get("step", "arrived"), case["text"]
    question = call.LINES[step][0] if step != "confirm" else call.current(call.CallState(step=step, arrived="yes", fill="half")).line_hi
    async with gate:
        (lean, p), prism_s = await patiently(lambda: understand(client, step, question, text))
        big, big_s = await patiently(lambda: ask_105b(client, step, question, text))
    clear = set(call.KEYS[step].values())
    t = time.perf_counter()
    words = fill_level(text) if step == "fill" else yes_no(text, step)
    parser_s = time.perf_counter() - t
    return {"expected": case["expected"] if case["expected"] in clear else None, "text": text, "lean": lean, "p": p,
            "prism": lean if lean in clear and p >= call.THRESHOLD else None,
            "parser": words if words in clear else None, "105b": big if big in clear else None,
            "guard": not_an_answer(text, step), "doubt": says_unsure(text),
            "s": {"prism": prism_s, "parser": parser_s, "105b": big_s}}  # fmt: skip


def play(v: dict, order: tuple, guards: bool, agree: bool) -> tuple[str | None, float]:
    if guards and v["guard"]:
        return None, 0.0
    spent, seen = 0.0, []
    for i, reader in enumerate(order):
        if guards and v["doubt"] and reader == "105b":
            continue
        spent += v["s"][reader]
        said = v[reader]
        others = [v["lean"] if o == "prism" else v[o] for o in order[:i]]
        if said and (not agree or i == 0 or said in others or all(o is None for o in others)):
            return said, spent
        seen.append(said)
    return None, spent


async def main() -> None:
    args = argparse.ArgumentParser()
    args.add_argument("--out", type=Path)
    out = args.parse_args().out
    client, gate = Sarvam(), asyncio.Semaphore(2)
    data = {}
    for name in SETS:
        cases = json.loads((HERE / f"voice_{name}.json").read_text(encoding="utf-8"))
        data[name] = await asyncio.gather(*(views(client, c, gate) for c in cases))
    await client.aclose()
    rows = []
    alone = [(r,) for r in ("prism", "parser", "105b")]
    for order in alone + list(permutations(("prism", "parser", "105b"))):
        for guards, agree in ((False, False), (True, False), (True, True)):
            row = {"order": " > ".join(order), "guards": guards, "agree": agree}
            spent = 0.0
            for name, vs in data.items():
                right = wrong = again = 0
                for v in vs:
                    got, s = play(v, order, guards, agree)
                    spent += s
                    right += got is not None and got == v["expected"]
                    wrong += got is not None and got != v["expected"]
                    again += got is None and v["expected"] is not None
                row[name] = [right, wrong, again]
            row["wrong"] = sum(row[n][1] for n in SETS)
            row["needless_again"] = sum(row[n][2] for n in SETS)
            row["mean_ms"] = round(1000 * spent / sum(map(len, data.values())), 1)
            rows.append(row)
    rows.sort(key=lambda r: (r["wrong"], r["needless_again"], r["mean_ms"]))
    for r in rows:
        print(json.dumps(r))
    if out:
        out.write_text(json.dumps({"rows": rows, "replies": data}, ensure_ascii=False, indent=1), encoding="utf-8")


if __name__ == "__main__":
    asyncio.run(main())
