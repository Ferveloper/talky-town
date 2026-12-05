from __future__ import annotations

import threading
from pathlib import Path
from typing import Any

from ..audio import float_wav
from ..catalog import Voice
from .base import Audio, NotReady, Status, SynthesisFailed

VOICES_FILE = "voices-v1.0.bin"
LANG = {"en": "en-us", "es": "es"}


class KokoroProvider:
    """Kokoro-82M through kokoro-onnx on CPU. Never downloads: files must already exist."""

    name = "kokoro"
    blocking = True

    def __init__(self, models_dir: Path, model_file: str, factory: Any = None):
        self._model = models_dir / model_file
        self._voices = models_dir / VOICES_FILE
        self._factory = factory
        self._engine: Any = None
        self._reason: str | None = None
        self._lock = threading.Lock()
        # One synthesis at a time per engine, even with SPEECH_MAX_CONCURRENCY > 1: the ONNX
        # session already uses every core and is not documented as safe for concurrent calls.
        self._synthesis = threading.Lock()

    def status(self) -> Status:
        return "ready" if self._engine is not None else "unavailable"

    def reason(self) -> str | None:
        return self._reason

    def load(self) -> None:
        with self._lock:
            if self._engine is not None:
                return
            if not self._model.is_file() or not self._voices.is_file():
                self._reason = "Model files missing: run scripts/download_models.py kokoro."
                return
            try:
                factory = self._factory
                if factory is None:
                    from kokoro_onnx import Kokoro

                    factory = Kokoro
                self._engine = factory(str(self._model), str(self._voices))
                self._reason = None
            except Exception:  # noqa: BLE001 - optional runtime, report a controlled reason
                self._reason = "Kokoro runtime failed to load (install the kokoro extra)."

    def synthesize_sync(self, text: str, voice: Voice) -> Audio:
        if self._engine is None:
            raise NotReady()
        try:
            with self._synthesis:
                samples, rate = self._engine.create(
                    text, voice=voice.voice_id, speed=0.95, lang=LANG[voice.locale]
                )
            return Audio(float_wav(samples, rate), "audio/wav")
        except Exception as error:  # noqa: BLE001
            raise SynthesisFailed() from error

    async def synthesize(self, text: str, voice: Voice) -> Audio:
        return self.synthesize_sync(text, voice)
