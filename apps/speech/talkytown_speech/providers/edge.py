from __future__ import annotations

from typing import Any

from ..catalog import Voice
from .base import Audio, NotReady, Status, UpstreamFailed


class EdgeProvider:
    """Optional cloud voices via edge-tts (unofficial Microsoft Edge online service).

    Avatar reply text leaves the TalkyTown host. The web app only requests this provider
    after an explicit, ephemeral adult choice; it is never an automatic fallback.
    """

    name = "edge"
    blocking = False

    def __init__(self, communicate: Any = None):
        self._communicate = communicate
        self._reason: str | None = None

    def status(self) -> Status:
        return "ready" if self._communicate is not None else "unavailable"

    def reason(self) -> str | None:
        return self._reason

    def load(self) -> None:
        if self._communicate is not None:
            return
        try:
            import edge_tts

            self._communicate = edge_tts.Communicate
        except Exception:  # noqa: BLE001
            self._reason = "edge-tts is not installed (install the edge extra)."

    async def synthesize(self, text: str, voice: Voice) -> Audio:
        if self._communicate is None:
            raise NotReady()
        data = bytearray()
        try:
            stream = self._communicate(text, voice.voice_id, rate="-10%").stream()
            async for chunk in stream:
                if chunk.get("type") == "audio":
                    data.extend(chunk["data"])
        except Exception as error:  # noqa: BLE001 - 403 token drift, rate limits, network
            raise UpstreamFailed() from error
        if not data:
            raise UpstreamFailed()
        return Audio(bytes(data), "audio/mpeg")
