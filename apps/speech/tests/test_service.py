from __future__ import annotations

import asyncio
import gc
import io
import json
import logging
import threading
import wave
from pathlib import Path

import pytest
from fastapi.testclient import TestClient

from talkytown_speech.app import create_app
from talkytown_speech.catalog import PROVIDER_INFO, resolve, voices
from talkytown_speech.config import ConfigError, Settings
from talkytown_speech.providers.base import Audio, NotReady
from talkytown_speech.providers.fake import FakeProvider

TOKEN = "t" * 40
AUTH = {"Authorization": f"Bearer {TOKEN}"}
BODY = {"provider": "fake", "locale": "en", "avatar": "luna", "text": "I like dogs too!"}


def settings(**overrides) -> Settings:
    base = dict(token=TOKEN, providers=("fake",), models_dir=Path("missing"), timeout_s=2.0)
    base.update(overrides)
    return Settings(**base)


def client(providers=None, **overrides) -> TestClient:
    registry = {"fake": FakeProvider()} if providers is None else providers
    return TestClient(create_app(settings(**overrides), registry))


class BlockingProvider:
    name = "kokoro"
    blocking = True

    def __init__(self, delay: float = 0, ready: bool = True):
        self.delay, self.ready, self.calls = delay, ready, []
        self.release = threading.Event()

    def status(self):
        return "ready" if self.ready else "unavailable"

    def reason(self):
        return None if self.ready else "missing"

    def load(self):
        return None

    def synthesize_sync(self, text, voice):
        self.calls.append((text, voice.voice_id))
        if self.delay:
            self.release.wait(self.delay)
        return Audio(b"RIFF....WAVE", "audio/wav")

    async def synthesize(self, text, voice):  # pragma: no cover - app uses sync path
        return self.synthesize_sync(text, voice)


def test_settings_require_strong_token_and_known_providers():
    with pytest.raises(ConfigError):
        Settings.from_env({"SPEECH_SERVICE_TOKEN": "short"})
    with pytest.raises(ConfigError):
        Settings.from_env({"SPEECH_SERVICE_TOKEN": TOKEN, "SPEECH_PROVIDERS": "kokoro,openai"})
    parsed = Settings.from_env({"SPEECH_SERVICE_TOKEN": TOKEN, "SPEECH_PROVIDERS": "edge,kokoro"})
    assert parsed.providers == ("edge", "kokoro")
    assert parsed.host == "127.0.0.1"


def test_catalogue_never_borrows_another_language_and_defaults_unknown_avatar_to_luna():
    assert resolve("kokoro", "es", "max").voice_id == "em_alex"
    # Pocket is English-only: Spanish never borrows an English voice.
    assert resolve("pocket", "es", "max") is None
    assert resolve("edge", "en", "nova").voice_id == "en-US-JennyNeural"
    for voice in voices("edge"):
        assert voice.voice_id.lower().startswith(f"{voice.locale}-")
    for provider in ("kokoro", "edge", "fake"):
        assert {(v.locale, v.avatar) for v in voices(provider)} == {
            ("en", "luna"),
            ("en", "max"),
            ("es", "luna"),
            ("es", "max"),
        }
    assert {(v.locale, v.avatar) for v in voices("pocket")} == {("en", "luna"), ("en", "max")}
    for provider in ("kokoro", "pocket", "edge", "fake"):
        assert all(voice.licence for voice in voices(provider))


def test_pocket_catalogue_declares_every_voice_licence():
    assert {v.voice_id: v.licence for v in voices("pocket")} == {
        "alba": "CC-BY-4.0, Alba MacKenna, kyutai/tts-voices alba-mackenna/casual.wav",
        "marius": "CC0-1.0, kyutai/tts-voices voice-donations/Selfie.wav",
    }
    assert PROVIDER_INFO["pocket"].attribution == (
        "Pocket TTS by Kyutai, CC BY 4.0 · Alba voice by Alba MacKenna, CC BY 4.0"
    )


def test_health_is_public_but_minimal():
    response = client().get("/health")
    assert response.status_code == 200
    assert response.json() == {"status": "ok"}
    assert response.headers["cache-control"] == "no-store"


def test_endpoints_require_bearer_token():
    api = client()
    assert api.get("/v1/providers").status_code == 401
    assert api.post("/v1/synthesize", json=BODY).status_code == 401
    bad = {"Authorization": "Bearer " + "x" * 40}
    assert api.post("/v1/synthesize", json=BODY, headers=bad).json() == {"code": "UNAUTHORIZED"}


def test_synthesize_returns_wav_without_caching_or_echoing_text():
    response = client().post("/v1/synthesize", json=BODY, headers=AUTH)
    assert response.status_code == 200
    assert response.headers["content-type"] == "audio/wav"
    assert response.headers["cache-control"] == "no-store"
    assert response.headers["x-speech-provider"] == "fake"
    with wave.open(io.BytesIO(response.content)) as audio:
        assert audio.getnchannels() == 1 and audio.getnframes() > 0
    assert b"dogs" not in response.content


@pytest.mark.parametrize(
    "patch",
    [
        {"text": ""},
        {"text": "x" * 2001},
        {"locale": "fr"},
        {"avatar": "../etc"},
        {"provider": "elevenlabs"},
        {"voice": "alba"},
        {"voice_prompt": "https://example.test/clone.wav"},
    ],
)
def test_invalid_requests_are_rejected_without_echoing_input(patch):
    response = client().post("/v1/synthesize", json={**BODY, **patch}, headers=AUTH)
    assert response.status_code == 400
    assert response.json() == {"code": "INVALID_REQUEST"}


def test_disabled_and_not_ready_providers_fail_closed():
    api = client({"fake": FakeProvider(), "kokoro": BlockingProvider(ready=False)})
    disabled = api.post("/v1/synthesize", json={**BODY, "provider": "edge"}, headers=AUTH)
    assert disabled.status_code == 404 and disabled.json() == {"code": "PROVIDER_DISABLED"}
    not_ready = api.post("/v1/synthesize", json={**BODY, "provider": "kokoro"}, headers=AUTH)
    assert not_ready.status_code == 503 and not_ready.json() == {"code": "PROVIDER_NOT_READY"}


def test_provider_list_reports_status_processing_and_locales():
    api = client({"fake": FakeProvider(), "kokoro": BlockingProvider(ready=False)})
    listed = api.get("/v1/providers", headers=AUTH).json()["items"]
    items = {item["provider"]: item for item in listed}
    assert items["fake"]["status"] == "ready" and items["fake"]["processing"] == "test"
    assert items["kokoro"] == {
        "provider": "kokoro",
        "processing": "local",
        "status": "unavailable",
        "reason": "missing",
        "locales": ["en", "es"],
        "attribution": None,
    }


def test_blocking_provider_uses_catalogue_voice_for_avatar():
    provider = BlockingProvider()
    api = client({"kokoro": provider})
    body = {**BODY, "provider": "kokoro", "locale": "es", "avatar": "max"}
    assert api.post("/v1/synthesize", json=body, headers=AUTH).status_code == 200
    assert provider.calls == [("I like dogs too!", "em_alex")]


def test_controlled_provider_errors_map_to_codes():
    class Failing(FakeProvider):
        async def synthesize(self, text, voice):
            raise NotReady()

    response = client({"fake": Failing()}).post("/v1/synthesize", json=BODY, headers=AUTH)
    assert response.status_code == 503 and response.json() == {"code": "PROVIDER_NOT_READY"}

    class Crashing(FakeProvider):
        async def synthesize(self, text, voice):
            raise RuntimeError("secret detail with I like dogs")

    response = client({"fake": Crashing()}).post("/v1/synthesize", json=BODY, headers=AUTH)
    assert response.status_code == 500 and response.json() == {"code": "SYNTHESIS_FAILED"}


def test_timeout_keeps_slot_until_cpu_work_really_finishes():
    provider = BlockingProvider(delay=5)
    body = {**BODY, "provider": "kokoro"}
    # One event loop for both requests, as under uvicorn.
    with client({"kokoro": provider}, timeout_s=1.0, queue_s=0.2) as api:
        assert api.post("/v1/synthesize", json=body, headers=AUTH).json() == {"code": "TIMEOUT"}
        # The worker thread still owns the only slot: a new request is rejected as busy.
        assert api.post("/v1/synthesize", json=body, headers=AUTH).json() == {"code": "BUSY"}
        provider.release.set()


def test_async_provider_timeout_cancels_upstream_work():
    cancelled = asyncio.Event()

    class Slow(FakeProvider):
        async def synthesize(self, text, voice):
            try:
                await asyncio.sleep(10)
            except asyncio.CancelledError:
                cancelled.set()
                raise

    with client({"fake": Slow()}, timeout_s=1.0, queue_s=0.2) as api:
        assert api.post("/v1/synthesize", json=BODY, headers=AUTH).json() == {"code": "TIMEOUT"}
        # Cancellation released the slot, so the next request is not BUSY.
        assert api.post("/v1/synthesize", json=BODY, headers=AUTH).json() == {"code": "TIMEOUT"}
    assert cancelled.is_set()


def test_late_failure_after_timeout_is_retrieved_without_asyncio_warning(caplog):
    class LateCrash(BlockingProvider):
        def synthesize_sync(self, text, voice):
            self.release.wait(5)
            raise RuntimeError("late failure mentioning I like dogs")

    provider = LateCrash()
    body = {**BODY, "provider": "kokoro"}
    caplog.set_level(logging.ERROR, logger="asyncio")
    with client({"kokoro": provider}, timeout_s=0.3, queue_s=2.0) as api:
        assert api.post("/v1/synthesize", json=body, headers=AUTH).json() == {"code": "TIMEOUT"}
        provider.release.set()
        # Queues behind the abandoned work, so it only runs once that task has failed.
        provider.release = threading.Event()
        provider.release.set()
        api.post("/v1/synthesize", json=body, headers=AUTH)
    gc.collect()
    assert "never retrieved" not in caplog.text
    assert "dogs" not in caplog.text


def asgi_synthesize(app, disconnect: bool) -> tuple[int, dict]:
    """Drive the ASGI app directly so the client can vanish after sending its body."""
    raw = json.dumps({**BODY}).encode()
    messages = [{"type": "http.request", "body": raw, "more_body": False}]
    sent: list[dict] = []

    async def receive():
        if messages:
            return messages.pop(0)
        if disconnect:
            return {"type": "http.disconnect"}
        await asyncio.Event().wait()  # Connected client: nothing more to read.

    async def send(message):
        sent.append(message)

    scope = {
        "type": "http",
        "asgi": {"version": "3.0"},
        "http_version": "1.1",
        "method": "POST",
        "scheme": "http",
        "path": "/v1/synthesize",
        "raw_path": b"/v1/synthesize",
        "query_string": b"",
        "root_path": "",
        "headers": [
            (b"authorization", AUTH["Authorization"].encode()),
            (b"content-type", b"application/json"),
            (b"content-length", str(len(raw)).encode()),
        ],
        "client": ("127.0.0.1", 1),
        "server": ("127.0.0.1", 8100),
    }
    asyncio.run(app(scope, receive, send))
    start = next(m for m in sent if m["type"] == "http.response.start")
    body = b"".join(m.get("body", b"") for m in sent if m["type"] == "http.response.body")
    return start["status"], json.loads(body) if body.startswith(b"{") else {}


def test_disconnected_client_releases_slot_before_cpu_work():
    calls = []

    class Recording(FakeProvider):
        async def synthesize(self, text, voice):
            calls.append(text)
            return await super().synthesize(text, voice)

    app = create_app(settings(max_concurrency=1, queue_s=0.2), {"fake": Recording()})
    assert asgi_synthesize(app, disconnect=True) == (499, {"code": "CLIENT_CLOSED"})
    assert calls == []
    # The only slot was released: a connected client is served (not BUSY).
    status, _ = asgi_synthesize(app, disconnect=False)
    assert status == 200 and calls == ["I like dogs too!"]
