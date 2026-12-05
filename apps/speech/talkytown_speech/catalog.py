"""Fixed avatar voice catalogue and licence manifest.

Requests never carry a voice identifier: callers send provider, locale and avatar code, and
the service resolves a pre-made catalogue voice. This keeps reference-audio voice cloning
unreachable (Pocket TTS also accepts audio paths/URLs as prompts) and keeps every spoken
voice covered by a reviewed licence entry. Missing Spanish never falls back to English.
"""

from __future__ import annotations

from dataclasses import dataclass
from typing import Literal

Locale = Literal["en", "es"]
Processing = Literal["local", "cloud", "test"]


@dataclass(frozen=True)
class Voice:
    provider: str
    locale: Locale
    avatar: str
    voice_id: str
    licence: str


@dataclass(frozen=True)
class ProviderInfo:
    name: str
    processing: Processing
    software_licence: str
    model_licence: str
    attribution: str | None = None


PROVIDER_INFO: dict[str, ProviderInfo] = {
    "kokoro": ProviderInfo(
        "kokoro",
        "local",
        "kokoro-onnx MIT; espeak-ng GPL-3.0 (phonemizer via espeakng-loader)",
        "Kokoro-82M weights and voices Apache-2.0",
    ),
    "pocket": ProviderInfo(
        "pocket",
        "local",
        "pocket-tts MIT",
        "Pocket TTS weights CC-BY-4.0 (gated on Hugging Face; cloning without consent "
        "prohibited); per-voice licences listed in docs/setup/phase9-enhanced-voices.md",
        attribution="Pocket TTS by Kyutai, CC BY 4.0 · Alba voice by Alba MacKenna, CC BY 4.0",
    ),
    "edge": ProviderInfo(
        "edge",
        "cloud",
        "edge-tts LGPL-3.0",
        "Microsoft Edge online voices: proprietary, unofficial access, no SLA",
    ),
    "fake": ProviderInfo("fake", "test", "TalkyTown MIT", "Generated silence for tests"),
}

_VOICES: tuple[Voice, ...] = (
    # Kokoro grades from VOICES.md: af_heart A; best male English voices only C+.
    Voice("kokoro", "en", "luna", "af_heart", "Apache-2.0"),
    Voice("kokoro", "en", "max", "am_michael", "Apache-2.0"),
    Voice("kokoro", "es", "luna", "ef_dora", "Apache-2.0"),
    Voice("kokoro", "es", "max", "em_alex", "Apache-2.0"),
    # Pocket is English-only: no Spanish voice has a declared licence, and Spanish never
    # borrows an English voice.
    Voice(
        "pocket",
        "en",
        "luna",
        "alba",
        "CC-BY-4.0, Alba MacKenna, kyutai/tts-voices alba-mackenna/casual.wav",
    ),
    Voice("pocket", "en", "max", "marius", "CC0-1.0, kyutai/tts-voices voice-donations/Selfie.wav"),
    # Adult, gentle Neural voices (approved decision: no child-sounding synthetic voices).
    Voice("edge", "en", "luna", "en-US-JennyNeural", "Microsoft proprietary"),
    Voice("edge", "en", "max", "en-US-GuyNeural", "Microsoft proprietary"),
    Voice("edge", "es", "luna", "es-ES-ElviraNeural", "Microsoft proprietary"),
    Voice("edge", "es", "max", "es-ES-AlvaroNeural", "Microsoft proprietary"),
    Voice("fake", "en", "luna", "fake-en-luna", "MIT"),
    Voice("fake", "en", "max", "fake-en-max", "MIT"),
    Voice("fake", "es", "luna", "fake-es-luna", "MIT"),
    Voice("fake", "es", "max", "fake-es-max", "MIT"),
)

DEFAULT_AVATAR = "luna"


def resolve(provider: str, locale: Locale, avatar: str) -> Voice | None:
    """Resolve a catalogue voice; unknown avatars use Luna's voice for the same locale."""
    for wanted in (avatar, DEFAULT_AVATAR):
        for voice in _VOICES:
            if voice.provider == provider and voice.locale == locale and voice.avatar == wanted:
                return voice
    return None


def voices(provider: str) -> list[Voice]:
    return [voice for voice in _VOICES if voice.provider == provider]
