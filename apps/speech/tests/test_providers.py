from __future__ import annotations

import asyncio
import io
import wave

import numpy as np
import pytest

from talkytown_speech.catalog import resolve
from talkytown_speech.providers.base import NotReady, SynthesisFailed, UpstreamFailed
from talkytown_speech.providers.edge import EdgeProvider
from talkytown_speech.providers.kokoro import KokoroProvider
from talkytown_speech.providers.pocket import PocketProvider


def frames(data: bytes) -> int:
    with wave.open(io.BytesIO(data)) as audio:
        return audio.getnframes()


class FakeKokoro:
    def __init__(self, model, voices):
        self.paths = (model, voices)
        self.calls = []

    def create(self, text, voice, speed, lang):
        self.calls.append((text, voice, speed, lang))
        return np.zeros(2400, dtype=np.float32), 24000


def test_kokoro_reports_missing_files_and_never_downloads(tmp_path):
    provider = KokoroProvider(tmp_path, "kokoro-v1.0.int8.onnx", factory=FakeKokoro)
    provider.load()
    assert provider.status() == "unavailable"
    assert "download_models.py" in provider.reason()
    with pytest.raises(NotReady):
        provider.synthesize_sync("Hi", resolve("kokoro", "en", "luna"))


def test_kokoro_synthesizes_with_language_and_catalogue_voice(tmp_path):
    (tmp_path / "kokoro-v1.0.int8.onnx").write_bytes(b"x")
    (tmp_path / "voices-v1.0.bin").write_bytes(b"x")
    provider = KokoroProvider(tmp_path, "kokoro-v1.0.int8.onnx", factory=FakeKokoro)
    provider.load()
    assert provider.status() == "ready"
    audio = provider.synthesize_sync("Hola", resolve("kokoro", "es", "max"))
    assert audio.media_type == "audio/wav" and frames(audio.data) == 2400
    assert provider._engine.calls == [("Hola", "em_alex", 0.95, "es")]


def test_kokoro_wraps_runtime_failures(tmp_path):
    (tmp_path / "kokoro-v1.0.int8.onnx").write_bytes(b"x")
    (tmp_path / "voices-v1.0.bin").write_bytes(b"x")

    class Broken(FakeKokoro):
        def create(self, *args, **kwargs):
            raise RuntimeError("phonemizer failed")

    provider = KokoroProvider(tmp_path, "kokoro-v1.0.int8.onnx", factory=Broken)
    provider.load()
    with pytest.raises(SynthesisFailed):
        provider.synthesize_sync("Hi", resolve("kokoro", "en", "luna"))


class FakePocketModel:
    sample_rate = 24000

    def __init__(self, language):
        self.language = language
        self.prompts = []

    def get_state_for_audio_prompt(self, prompt):
        self.prompts.append(prompt)
        return ("state", self.language, prompt)

    def generate_audio(self, state, text):
        assert state[0] == "state"
        return np.zeros(1200, dtype=np.float32)


def test_pocket_preloads_only_catalogue_voices_per_language():
    models = {}

    def loader(language):
        models[language] = FakePocketModel(language)
        return models[language]

    provider = PocketProvider(loader=loader)
    provider.load()
    assert provider.status() == "ready"
    assert sorted(models) == ["english", "spanish"]
    assert sorted(models["english"].prompts) == ["alba", "marius"]
    assert models["spanish"].prompts == ["lola"]
    audio = provider.synthesize_sync("Hola", resolve("pocket", "es", "max"))
    assert frames(audio.data) == 1200


def test_pocket_gated_or_missing_runtime_is_controlled():
    def loader(language):
        raise PermissionError("401 gated repo")

    provider = PocketProvider(loader=loader)
    provider.load()
    assert provider.status() == "unavailable"
    assert "HF_TOKEN" in provider.reason()
    with pytest.raises(NotReady):
        provider.synthesize_sync("Hi", resolve("pocket", "en", "luna"))


def test_edge_collects_audio_chunks_with_slower_rate():
    seen = {}

    class Communicate:
        def __init__(self, text, voice, rate):
            seen.update(text=text, voice=voice, rate=rate)

        async def stream(self):
            yield {"type": "WordBoundary"}
            yield {"type": "audio", "data": b"ID3"}
            yield {"type": "audio", "data": b"mp3"}

    provider = EdgeProvider(communicate=Communicate)
    audio = asyncio.run(provider.synthesize("Hello", resolve("edge", "en", "max")))
    assert audio.data == b"ID3mp3" and audio.media_type == "audio/mpeg"
    assert seen == {"text": "Hello", "voice": "en-US-GuyNeural", "rate": "-10%"}


@pytest.mark.parametrize("chunks", [[], RuntimeError("403 Sec-MS-GEC")])
def test_edge_upstream_failures_are_controlled(chunks):
    class Communicate:
        def __init__(self, *args, **kwargs):
            pass

        async def stream(self):
            if isinstance(chunks, Exception):
                raise chunks
            for chunk in chunks:
                yield chunk

    provider = EdgeProvider(communicate=Communicate)
    with pytest.raises(UpstreamFailed):
        asyncio.run(provider.synthesize("Hello", resolve("edge", "en", "luna")))
