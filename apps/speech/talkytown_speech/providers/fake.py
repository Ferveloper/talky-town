from __future__ import annotations

from ..audio import pcm16_wav
from ..catalog import Voice
from .base import Audio, Status


class FakeProvider:
    """Deterministic test provider: short silence proportional to text length."""

    name = "fake"
    blocking = False

    def status(self) -> Status:
        return "ready"

    def reason(self) -> str | None:
        return None

    def load(self) -> None:
        return None

    async def synthesize(self, text: str, voice: Voice) -> Audio:
        rate = 8000
        frames = min(len(text) * 160, rate * 3)  # <=3 s, 20 ms per character
        return Audio(pcm16_wav(b"\x00\x00" * frames, rate), "audio/wav")
