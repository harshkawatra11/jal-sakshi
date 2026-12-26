"""Speak every fixed call line once into web/public/voice, so a call costs nothing to speak.

    cd backend && uv run python ../scripts/render_prompts.py
"""
import asyncio
import sys
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]
sys.path.insert(0, str(ROOT / "backend"))

from app.voice.call import LINES
from app.voice.sarvam import Sarvam, SarvamError

OUT = ROOT / "web" / "public" / "voice"


async def main(client: Sarvam | None = None, out: Path = OUT) -> int:
    client = client or Sarvam()
    if not client.available:
        print("SARVAM_API_KEY is empty. Paste it into backend/.env and run again. No clips were written.")
        return 1
    out.mkdir(parents=True, exist_ok=True)
    gate = asyncio.Semaphore(3)

    async def render(name: str, text: str) -> int:
        async with gate:
            try:
                (out / f"{name}.wav").write_bytes(await client.speak(text))
                return 0
            except SarvamError as err:
                print(f"FAIL  {name}: {err}")
                return 1

    failed = sum(await asyncio.gather(*(render(name, hi) for name, (hi, _) in LINES.items())))
    await client.aclose()
    print(f"{len(LINES) - failed} of {len(LINES)} clips written to {out}")
    return 1 if failed else 0


if __name__ == "__main__":
    sys.stdout.reconfigure(encoding="utf-8")
    sys.exit(asyncio.run(main()))
