from __future__ import annotations

import io
import wave
from typing import Any


def pcm16_wav(frames: bytes, sample_rate: int) -> bytes:
    buffer = io.BytesIO()
    with wave.open(buffer, "wb") as output:
        output.setnchannels(1)
        output.setsampwidth(2)
        output.setframerate(sample_rate)
        output.writeframes(frames)
    return buffer.getvalue()


def float_wav(samples: Any, sample_rate: int) -> bytes:
    """Encode mono float PCM in [-1, 1] (numpy array or torch tensor) as 16-bit WAV."""
    import numpy as np

    if hasattr(samples, "detach"):
        samples = samples.detach().cpu().numpy()
    data = np.asarray(samples, dtype=np.float32).reshape(-1)
    if data.size == 0 or not np.isfinite(data).all():
        raise ValueError("Synthesized audio is empty or invalid.")
    pcm = (np.clip(data, -1.0, 1.0) * 32767).astype("<i2")
    return pcm16_wav(pcm.tobytes(), int(sample_rate))
