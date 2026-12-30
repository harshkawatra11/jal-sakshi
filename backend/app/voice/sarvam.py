"""The four Sarvam calls. REST only: a villager's reply is a few seconds long."""
import asyncio
import base64
import os
from pathlib import Path

import httpx
from dotenv import dotenv_values

BASE = "https://api.sarvam.ai"
ENV_FILE = Path(__file__).resolve().parents[2] / ".env"  # backend/.env
SPEAKER = "simran_hi_assistant"


class SarvamError(Exception):
    """A Sarvam call failed. Messages never carry headers or the key."""


class MissingKey(SarvamError):
    pass


def load_key(env_file: Path = ENV_FILE) -> str:
    """The environment wins (Cloud Run Secret Manager), otherwise backend/.env."""
    return (os.environ.get("SARVAM_API_KEY") or dotenv_values(env_file).get("SARVAM_API_KEY") or "").strip()


class Sarvam:
    def __init__(
        self,
        api_key: str | None = None,
        transport: httpx.AsyncBaseTransport | None = None,
        speaker: str = SPEAKER,
        retry_wait: float = 0.3,
    ):
        self._key = load_key() if api_key is None else api_key
        self._http = httpx.AsyncClient(base_url=BASE, transport=transport)
        self.speaker = speaker
        self._retry_wait = retry_wait

    @property
    def available(self) -> bool:
        return bool(self._key)

    async def aclose(self) -> None:
        await self._http.aclose()

    async def _send(self, path: str, timeout: float, **kwargs) -> httpx.Response:
        if not self._key:
            raise MissingKey("SARVAM_API_KEY is empty. Add it to backend/.env")
        for attempt in (1, 2):
            try:
                response = await self._http.post(
                    path, timeout=timeout, headers={"api-subscription-key": self._key}, **kwargs
                )
            except httpx.HTTPError as err:
                raise SarvamError(f"{path}: {type(err).__name__}") from None
            if attempt == 1 and (response.status_code == 429 or response.status_code >= 500):
                await asyncio.sleep(self._retry_wait)
                continue
            return response

    async def _json(self, path: str, timeout: float, **kwargs) -> dict:
        return _read(await self._send(path, timeout, **kwargs), path)

    async def hear(self, wav: bytes, language: str = "hi-IN", mode: str | None = None) -> str:
        # https://docs.sarvam.ai/api-reference-docs/speech-to-text/transcribe
        path = "/speech-to-text"
        for model in ("saaras:v4", "saaras:v3"):
            response = await self._send(
                path,
                8,
                files={"file": ("reply.wav", wav, "audio/wav")},
                data={"model": model, "language_code": language} | ({"mode": mode} if mode else {}),
            )
            if response.status_code not in (400, 404, 422):  # anything else is not about the model
                break
        return _pick(_read(response, path), path, "transcript")

    async def speak(self, text: str, language: str = "hi-IN", sample_rate: int = 24000) -> bytes:
        # https://docs.sarvam.ai/api-reference-docs/text-to-speech/convert
        path = "/text-to-speech"
        body = {
            "text": text,
            "language_code": language,
            "speaker": self.speaker,
            "model": "bulbul:v4-flash",
            "speech_sample_rate": sample_rate,
            "output_audio_codec": "wav",
        }
        return base64.b64decode(_pick(await self._json(path, 8, json=body), path, "audios", 0))

    async def understand(self, state: dict, questions: dict) -> dict:
        # https://docs.sarvam.ai/api-reference/decisions/systemone
        path = "/v2/systemone"
        body = {"model": "sarvam-prism", "state": state, "questions": questions}
        return _pick(await self._json(path, 4, json=body), path, "answers")

    async def converse(self, messages: list[dict], tools: list[dict] | None = None, tool_choice=None, timeout: float = 12) -> dict:
        # https://docs.sarvam.ai/api-reference/chat/chat-completions-v2
        path = "/v2/chat/completions"
        body = {"model": "sarvam-105b-conversations", "messages": messages}
        if tools:
            body["tools"] = tools
        if tool_choice:
            body["tool_choice"] = tool_choice
        return _pick(await self._json(path, timeout, json=body), path, "choices", 0, "message")


def _read(response: httpx.Response, path: str) -> dict:
    if response.status_code != 200:
        raise SarvamError(f"{path}: HTTP {response.status_code}")
    try:
        return response.json()
    except ValueError:
        raise SarvamError(f"{path}: reply was not JSON") from None


def _pick(data, path: str, *keys):
    try:
        for key in keys:
            data = data[key]
    except (KeyError, IndexError, TypeError):
        raise SarvamError(f"{path}: reply had an unexpected shape") from None
    return data
