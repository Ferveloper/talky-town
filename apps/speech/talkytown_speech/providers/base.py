from __future__ import annotations

from dataclasses import dataclass
from typing import Literal, Protocol

from ..catalog import Voice

Status = Literal["ready", "loading", "unavailable"]


@dataclass(frozen=True)
class Audio:
    data: bytes
    media_type: Literal["audio/wav", "audio/mpeg"]


class ProviderError(Exception):
    """Controlled failure. `code` is safe to return; never include synthesized text."""

    def __init__(self, code: str, status: int):
        super().__init__(code)
        self.code = code
        self.status = status


class NotReady(ProviderError):
    def __init__(self) -> None:
        super().__init__("PROVIDER_NOT_READY", 503)


class UpstreamFailed(ProviderError):
    def __init__(self) -> None:
        super().__init__("UPSTREAM_FAILED", 502)


class SynthesisFailed(ProviderError):
    def __init__(self) -> None:
        super().__init__("SYNTHESIS_FAILED", 500)


class Provider(Protocol):
    name: str
    blocking: bool
    """True for CPU-bound local models run in a worker thread."""

    def status(self) -> Status: ...

    def reason(self) -> str | None:
        """Operator-facing reason for unavailability (no secrets, no content)."""
        ...

    def load(self) -> None:
        """Load models eagerly. Must not download anything."""
        ...

    async def synthesize(self, text: str, voice: Voice) -> Audio: ...
