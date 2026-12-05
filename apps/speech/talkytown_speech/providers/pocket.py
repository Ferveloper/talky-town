from __future__ import annotations

import threading
from typing import Any

from ..audio import float_wav
from ..catalog import Voice, voices
from .base import Audio, NotReady, Status, SynthesisFailed

# Pocket TTS ships one model per language; only languages with a catalogue voice are loaded.
LANGUAGE = {"en": "english", "es": "spanish"}


class PocketProvider:
    """Kyutai Pocket TTS on CPU with catalogue voices only.

    `get_state_for_audio_prompt` also accepts audio files/URLs (voice cloning). Only names
    from the fixed catalogue ever reach it, so cloning is unreachable through this service.
    Weights are gated on Hugging Face: accept the model terms and provide HF_TOKEN; the
    first load downloads into the Hugging Face cache, never during a child request.
    """

    name = "pocket"
    blocking = True

    def __init__(self, loader: Any = None):
        self._loader = loader
        self._models: dict[str, Any] = {}
        self._states: dict[tuple[str, str], Any] = {}
        self._reason: str | None = None
        self._lock = threading.Lock()
        # Stateful streaming model: one synthesis at a time per provider.
        self._synthesis = threading.Lock()
        self._allowed = {(v.locale, v.voice_id) for v in voices("pocket")}
        self._languages = {
            locale: LANGUAGE[locale] for locale in sorted({locale for locale, _ in self._allowed})
        }

    def status(self) -> Status:
        loaded = bool(self._languages) and self._languages.keys() <= self._models.keys()
        return "ready" if loaded else "unavailable"

    def reason(self) -> str | None:
        return self._reason

    def load(self) -> None:
        with self._lock:
            try:
                loader = self._loader
                if loader is None:
                    from pocket_tts import TTSModel

                    loader = TTSModel.load_model
                for locale, language in self._languages.items():
                    if locale in self._models:
                        continue
                    model = loader(language=language)
                    for allowed_locale, name in self._allowed:
                        if allowed_locale == locale:
                            self._states[(locale, name)] = model.get_state_for_audio_prompt(name)
                    self._models[locale] = model
                self._reason = None
            except Exception:  # noqa: BLE001
                self._reason = (
                    "Pocket TTS failed to load: install the pocket extra, accept the gated "
                    "model terms on Hugging Face and set HF_TOKEN."
                )

    def synthesize_sync(self, text: str, voice: Voice) -> Audio:
        model = self._models.get(voice.locale)
        state = self._states.get((voice.locale, voice.voice_id))
        if model is None or state is None:
            raise NotReady()
        try:
            with self._synthesis:
                audio = model.generate_audio(state, text)
            return Audio(float_wav(audio, model.sample_rate), "audio/wav")
        except Exception as error:  # noqa: BLE001
            raise SynthesisFailed() from error

    async def synthesize(self, text: str, voice: Voice) -> Audio:
        return self.synthesize_sync(text, voice)
