"""One live call to each Sarvam endpoint. Run before trusting any voice code.

    cd backend && uv run python ../scripts/probe_sarvam.py
"""
import asyncio
import io
import sys
import time
import wave
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parents[1] / "backend"))

from app.voice.sarvam import Sarvam, SarvamError
from app.voice.turn import understand

LINE = "हाँ, आज पानी का टैंकर आ गया।"


def rate(wav: bytes) -> int:
    with wave.open(io.BytesIO(wav)) as f:
        return f.getframerate()


async def main(client: Sarvam | None = None) -> int:
    client = client or Sarvam()
    if not client.available:
        print("SARVAM_API_KEY is empty. Paste it into backend/.env and run again. Nothing was sent.")
        return 1
    failed = 0

    async def check(name, call, show):
        nonlocal failed
        start = time.perf_counter()
        try:
            out = await call
            print(f"OK    {name}: {show(out)} ({time.perf_counter() - start:.2f} s)")
            return out
        except (SarvamError, wave.Error, EOFError) as err:
            failed += 1
            print(f"FAIL  {name}: {err}")

    await check("speak 24 kHz", client.speak(LINE), lambda w: f"{len(w)} bytes, {rate(w)} Hz")
    wav = await check("speak 16 kHz", client.speak(LINE, sample_rate=16000), lambda w: f"{rate(w)} Hz")
    if wav:
        await check("hear", client.hear(wav), str)
    await check(
        "understand",
        understand(client, "arrived", "क्या आज टैंकर आया?", LINE),
        lambda out: f"{out[0]} at {out[1]:.2f}",
    )
    await check(
        "converse",
        client.converse([{"role": "user", "content": "एक शब्द में नमस्ते कहिए।"}]),
        lambda m: str(m.get("content"))[:60],
    )
    await client.aclose()
    return 1 if failed else 0


if __name__ == "__main__":
    sys.stdout.reconfigure(encoding="utf-8")
    sys.exit(asyncio.run(main()))
