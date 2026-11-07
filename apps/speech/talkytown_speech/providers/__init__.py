from __future__ import annotations

from ..config import Settings
from .base import Provider


def build_providers(settings: Settings) -> dict[str, Provider]:
    """Instantiate enabled providers lazily; optional dependencies import only when enabled."""
    providers: dict[str, Provider] = {}
    for name in settings.providers:
        if name == "kokoro":
            from .kokoro import KokoroProvider

            providers[name] = KokoroProvider(settings.models_dir, settings.kokoro_model)
        elif name == "pocket":
            from .pocket import PocketProvider

            providers[name] = PocketProvider()
        elif name == "edge":
            from .edge import EdgeProvider

            providers[name] = EdgeProvider()
        elif name == "fake":
            from .fake import FakeProvider

            providers[name] = FakeProvider()
    return providers
