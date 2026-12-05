from __future__ import annotations

import os
from dataclasses import dataclass
from pathlib import Path

PROVIDERS = ("kokoro", "pocket", "edge", "fake")
DEFAULT_MODELS_DIR = Path(__file__).resolve().parent.parent / "models"


class ConfigError(ValueError):
    pass


@dataclass(frozen=True)
class Settings:
    token: str
    providers: tuple[str, ...]
    models_dir: Path
    host: str = "127.0.0.1"
    port: int = 8100
    timeout_s: float = 45.0
    queue_s: float = 10.0
    max_concurrency: int = 1
    kokoro_model: str = "kokoro-v1.0.int8.onnx"

    @staticmethod
    def from_env(env: dict[str, str] | None = None) -> Settings:
        env = dict(os.environ if env is None else env)
        token = env.get("SPEECH_SERVICE_TOKEN", "")
        if len(token.strip()) < 32 or any(c in token for c in "\r\n"):
            raise ConfigError("SPEECH_SERVICE_TOKEN must have at least 32 characters.")
        raw = [p.strip() for p in env.get("SPEECH_PROVIDERS", "kokoro").split(",") if p.strip()]
        unknown = sorted(set(raw) - set(PROVIDERS))
        if unknown or not raw:
            raise ConfigError(f"SPEECH_PROVIDERS contains unsupported values: {unknown}")
        host = env.get("SPEECH_HOST", "127.0.0.1")
        try:
            port = int(env.get("SPEECH_PORT", "8100"))
            timeout_s = float(env.get("SPEECH_TIMEOUT_S", "45"))
            concurrency = int(env.get("SPEECH_MAX_CONCURRENCY", "1"))
        except ValueError as error:
            raise ConfigError("Invalid numeric speech configuration.") from error
        if not 1 <= port <= 65535 or not 1 <= timeout_s <= 300 or not 1 <= concurrency <= 4:
            raise ConfigError("Speech port, timeout or concurrency is out of range.")
        return Settings(
            token=token,
            providers=tuple(dict.fromkeys(raw)),
            models_dir=Path(env.get("SPEECH_MODELS_DIR") or DEFAULT_MODELS_DIR),
            host=host,
            port=port,
            timeout_s=timeout_s,
            max_concurrency=concurrency,
        )
