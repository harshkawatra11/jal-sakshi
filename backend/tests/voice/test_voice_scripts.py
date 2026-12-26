import importlib.util
from pathlib import Path

import pytest

from app.voice.sarvam import Sarvam

SCRIPTS = Path(__file__).resolve().parents[3] / "scripts"


def load(name):
    spec = importlib.util.spec_from_file_location(name, SCRIPTS / f"{name}.py")
    module = importlib.util.module_from_spec(spec)
    spec.loader.exec_module(module)
    return module


@pytest.mark.parametrize("name", ["probe_sarvam", "render_prompts"])
async def test_missing_key_message(name, capsys):
    assert await load(name).main(Sarvam(api_key="")) == 1
    assert "SARVAM_API_KEY" in capsys.readouterr().out


async def test_render_writes_one_clip_per_line(tmp_path):
    class Fake(Sarvam):
        async def speak(self, text, language="hi-IN", sample_rate=24000):
            return b"RIFF" + text.encode()

    assert await load("render_prompts").main(Fake(api_key="k"), out=tmp_path) == 0
    assert len(list(tmp_path.glob("*.wav"))) == 18
    assert (tmp_path / "confirm_no_little.wav").read_bytes().startswith(b"RIFF")
