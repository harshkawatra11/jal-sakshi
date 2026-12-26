import json
from collections import Counter
from pathlib import Path

import httpx

from app.voice.sarvam import Sarvam
from evals.eval_voice import CASES, load_cases, run

NO_KEY = Sarvam(api_key="")


def test_forty_cases():
    cases = load_cases(CASES)
    assert Counter(c["expected"] for c in cases) == {"yes": 15, "no": 15, "unsure": 10}
    assert len({c["id"] for c in cases}) == 40


async def test_word_matching_alone_never_records_a_wrong_no():
    result = await run(load_cases(CASES), NO_KEY, use_prism=False)
    assert result["wrong_no"] == 0 and result["total"]["wrong"] == 0


async def test_counts_and_wrong_no(tmp_path: Path):
    def handler(request):
        reply = json.loads(request.content)["state"]["reply"]
        p = {"yes": 0, "no": 1.0, "unsure": 0} if reply != "c" else {"yes": 0.4, "no": 0.3, "unsure": 0.3}
        return httpx.Response(200, json={"answers": {n: {"probabilities": p} for n in ("forward", "reverse")}})

    cases = [
        {"id": "1", "text": "a", "expected": "no"},
        {"id": "2", "text": "b", "expected": "yes"},
        {"id": "3", "text": "c", "expected": "unsure"},
        {"id": "4", "audio": str(tmp_path / "missing.wav"), "expected": "yes"},
    ]
    result = await run(cases, Sarvam(api_key="k", transport=httpx.MockTransport(handler)), use_prism=True)
    assert result["total"] == {"right": 1, "wrong": 1, "asked_again": 1}
    assert result["by_expected"]["yes"] == {"right": 0, "wrong": 1, "asked_again": 0}
    assert result["wrong_no"] == 1 and result["skipped"] == 1 and result["prism_failures"] == 0


async def test_prism_failures_are_counted_not_hidden():
    client = Sarvam(api_key="k", transport=httpx.MockTransport(lambda r: httpx.Response(500)), retry_wait=0)
    result = await run([{"id": "1", "text": "नहीं आया", "expected": "no"}], client, use_prism=True)
    assert result["prism_failures"] == 1 and result["total"]["right"] == 1
