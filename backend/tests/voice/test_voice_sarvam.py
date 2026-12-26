import base64
import json

import httpx
import pytest

from app.voice.sarvam import MissingKey, Sarvam, SarvamError, load_key


def client(handler):
    return Sarvam(api_key="test-key", transport=httpx.MockTransport(handler), retry_wait=0)


async def test_hear_sends_multipart_wav_to_saaras():
    seen = {}

    def handler(request):
        seen.update(url=str(request.url), key=request.headers["api-subscription-key"], body=request.content)
        seen["timeout"] = request.extensions["timeout"]["read"]
        return httpx.Response(200, json={"transcript": "हाँ आ गया"})

    assert await client(handler).hear(b"RIFFdata") == "हाँ आ गया"
    assert seen["url"] == "https://api.sarvam.ai/speech-to-text" and seen["key"] == "test-key"
    assert b"saaras:v4" in seen["body"] and b"hi-IN" in seen["body"] and b"RIFFdata" in seen["body"]
    assert seen["timeout"] == 8


async def test_hear_falls_back_to_v3_when_v4_is_refused():
    models = []

    def handler(request):
        models.append("v3" if b"saaras:v3" in request.content else "v4")
        return httpx.Response(400) if models[-1] == "v4" else httpx.Response(200, json={"transcript": "ok"})

    assert await client(handler).hear(b"x") == "ok"
    assert models == ["v4", "v3"]


async def test_speak_returns_decoded_wav():
    def handler(request):
        body = json.loads(request.content)
        assert str(request.url) == "https://api.sarvam.ai/text-to-speech"
        assert body == {
            "text": "नमस्ते",
            "language_code": "hi-IN",
            "speaker": "simran_hi_assistant",
            "model": "bulbul:v4-flash",
            "speech_sample_rate": 24000,
            "output_audio_codec": "wav",
        }
        return httpx.Response(200, json={"audios": [base64.b64encode(b"RIFFwav").decode()]})

    assert await client(handler).speak("नमस्ते") == b"RIFFwav"


async def test_understand_posts_prism_questions():
    def handler(request):
        body = json.loads(request.content)
        assert str(request.url) == "https://api.sarvam.ai/v2/systemone"
        assert body["model"] == "sarvam-prism" and body["state"] == {"reply": "हाँ"}
        assert request.extensions["timeout"]["read"] == 4
        return httpx.Response(200, json={"answers": {"a": {"choice": "yes"}}})

    assert await client(handler).understand({"reply": "हाँ"}, {"a": {}}) == {"a": {"choice": "yes"}}


async def test_converse_returns_the_message():
    def handler(request):
        body = json.loads(request.content)
        assert str(request.url) == "https://api.sarvam.ai/v2/chat/completions"
        assert body["model"] == "sarvam-105b-conversations" and body["tools"] == [{"type": "function"}]
        assert request.extensions["timeout"]["read"] == 12
        return httpx.Response(200, json={"choices": [{"message": {"content": "ठीक"}}]})

    out = await client(handler).converse([{"role": "user", "content": "hi"}], tools=[{"type": "function"}])
    assert out == {"content": "ठीक"}


@pytest.mark.parametrize("status", [429, 500, 503])
async def test_one_retry_then_success(status):
    calls = []

    def handler(request):
        calls.append(1)
        return httpx.Response(status) if len(calls) == 1 else httpx.Response(200, json={"transcript": "ok"})

    assert await client(handler).hear(b"x") == "ok"
    assert len(calls) == 2


@pytest.mark.parametrize("status,expected_calls", [(500, 2), (403, 1)])
async def test_failure_raises_without_leaking_the_key(status, expected_calls):
    calls = []

    def handler(request):
        calls.append(1)
        return httpx.Response(status)

    with pytest.raises(SarvamError) as err:
        await client(handler).speak("x")
    assert len(calls) == expected_calls and "test-key" not in str(err.value)


async def test_timeout_and_bad_shape_are_sarvam_errors():
    def slow(request):
        raise httpx.ReadTimeout("slow", request=request)

    with pytest.raises(SarvamError):
        await client(slow).hear(b"x")
    with pytest.raises(SarvamError):
        await client(lambda r: httpx.Response(200, json={})).hear(b"x")


async def test_missing_key_is_reported_before_any_request():
    def handler(request):
        raise AssertionError("no request expected")

    voice = Sarvam(api_key="", transport=httpx.MockTransport(handler))
    assert not voice.available
    with pytest.raises(MissingKey, match="SARVAM_API_KEY"):
        await voice.speak("x")


def test_key_comes_from_the_env_file(tmp_path, monkeypatch):
    monkeypatch.delenv("SARVAM_API_KEY", raising=False)
    env = tmp_path / ".env"
    assert load_key(env) == ""
    env.write_text('# c\nWEB_ORIGIN=x\nSARVAM_API_KEY="abc"\n', encoding="utf-8")
    assert load_key(env) == "abc"
    monkeypatch.setenv("SARVAM_API_KEY", "from-secret-manager")
    assert load_key(env) == "from-secret-manager"


async def test_hear_takes_an_optional_mode():
    bodies = []

    def handler(request):
        bodies.append(request.content)
        return httpx.Response(200, json={"transcript": "x"})

    await client(handler).hear(b"x")
    await client(handler).hear(b"x", mode="codemix")
    assert b'name="mode"' not in bodies[0] and b"codemix" in bodies[1]
