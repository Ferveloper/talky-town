"""Measure avatar voice providers on this machine with a fixed fictional corpus.

Usage: uv run --extra kokoro --extra edge python scripts/benchmark.py kokoro edge [--out DIR]

Reports load time, per-utterance synthesis time, audio duration, real-time factor and peak
process RSS. With --out, writes WAV/MP3 samples for the human listening rubric (naturalness,
pronunciation, child suitability, text adherence; 1-5). The edge provider sends this fixed
corpus to Microsoft; never put personal data in the corpus.
"""

from __future__ import annotations

import argparse
import asyncio
import io
import statistics
import sys
import time
import wave
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parent.parent))
from talkytown_speech.catalog import resolve  # noqa: E402
from talkytown_speech.config import DEFAULT_MODELS_DIR  # noqa: E402
from talkytown_speech.providers.base import Audio  # noqa: E402

# Short/medium/long mock-style replies plus reviewed safety wording, all fictional.
CORPUS: list[tuple[str, str, str]] = [
    ("en", "luna", "Great job! Dogs are wonderful. What is your favourite animal?"),
    ("en", "max", "Let's talk about something fun and safe. How about animals, space or games?"),
    (
        "en",
        "luna",
        "Nice try! We say 'I like dogs', not 'I likes dogs'. Dogs can run fast and they love "
        "to play. Can you tell me what colour your favourite animal is?",
    ),
    ("en", "max", "Mission complete! You found three animals. You earned a new badge!"),
    ("es", "luna", "Gracias por contármelo. Habla con un adulto de confianza ahora mismo."),
    ("es", "max", "Si alguien te hace daño o te molesta, cuéntaselo a un adulto de confianza."),
]


def rss_mb() -> float | None:
    try:
        import psutil  # type: ignore[import-not-found]

        return psutil.Process().memory_info().rss / 1_000_000
    except ImportError:
        if sys.platform == "win32":
            return windows_peak_mb()
        import resource

        return resource.getrusage(resource.RUSAGE_SELF).ru_maxrss / 1000


def windows_peak_mb() -> float | None:
    import ctypes
    from ctypes import wintypes

    class Counters(ctypes.Structure):
        _fields_ = [
            ("cb", wintypes.DWORD),
            ("PageFaultCount", wintypes.DWORD),
            ("PeakWorkingSetSize", ctypes.c_size_t),
            ("WorkingSetSize", ctypes.c_size_t),
            ("QuotaPeakPagedPoolUsage", ctypes.c_size_t),
            ("QuotaPagedPoolUsage", ctypes.c_size_t),
            ("QuotaPeakNonPagedPoolUsage", ctypes.c_size_t),
            ("QuotaNonPagedPoolUsage", ctypes.c_size_t),
            ("PagefileUsage", ctypes.c_size_t),
            ("PeakPagefileUsage", ctypes.c_size_t),
        ]

    counters = Counters()
    counters.cb = ctypes.sizeof(Counters)
    current = ctypes.windll.kernel32.GetCurrentProcess
    current.restype = wintypes.HANDLE
    info = ctypes.windll.psapi.GetProcessMemoryInfo
    info.argtypes = [wintypes.HANDLE, ctypes.POINTER(Counters), wintypes.DWORD]
    if not info(current(), ctypes.byref(counters), counters.cb):
        return None
    return round(counters.PeakWorkingSetSize / 1_000_000)


def duration(audio: Audio) -> float | None:
    if audio.media_type != "audio/wav":
        return None
    with wave.open(io.BytesIO(audio.data)) as source:
        return source.getnframes() / source.getframerate()


def build(name: str):
    if name == "kokoro":
        from talkytown_speech.providers.kokoro import KokoroProvider

        return KokoroProvider(DEFAULT_MODELS_DIR, "kokoro-v1.0.int8.onnx")
    if name == "pocket":
        from talkytown_speech.providers.pocket import PocketProvider

        return PocketProvider()
    from talkytown_speech.providers.edge import EdgeProvider

    return EdgeProvider()


async def run(name: str, out: Path | None) -> None:
    provider = build(name)
    started = time.perf_counter()
    provider.load()
    load_s = time.perf_counter() - started
    print(f"\n## {name}: status={provider.status()} load={load_s:.2f}s rss={rss_mb()} MB")
    if provider.status() != "ready":
        print(f"   unavailable: {provider.reason()}")
        return
    times: list[float] = []
    for index, (locale, avatar, text) in enumerate(CORPUS):
        voice = resolve(name, locale, avatar)
        if voice is None:
            # e.g. Pocket is English-only: never borrow another language's voice.
            print(f"   {index} {locale}/{avatar}: skipped (no catalogue voice)")
            continue
        started = time.perf_counter()
        try:
            if provider.blocking:
                audio = provider.synthesize_sync(text, voice)
            else:
                audio = await provider.synthesize(text, voice)
        except Exception as error:  # noqa: BLE001
            print(f"   {index} {locale}/{avatar}: FAILED {type(error).__name__}")
            continue
        elapsed = time.perf_counter() - started
        times.append(elapsed)
        seconds = duration(audio)
        rtf = f"{elapsed / seconds:.2f}" if seconds else "n/a"
        length = f"{seconds:.2f}s" if seconds else f"{len(audio.data) // 1024} KB"
        print(
            f"   {index} {locale}/{avatar} {voice.voice_id}: synth={elapsed:.2f}s "
            f"audio={length} rtf={rtf} chars={len(text)}"
        )
        if out:
            suffix = "wav" if audio.media_type == "audio/wav" else "mp3"
            (out / f"{name}-{index}-{locale}-{avatar}.{suffix}").write_bytes(audio.data)
    if times:
        print(
            f"   median={statistics.median(times):.2f}s max={max(times):.2f}s "
            f"peak_rss={rss_mb()} MB"
        )


def main() -> None:
    parser = argparse.ArgumentParser()
    parser.add_argument("providers", nargs="+", choices=["kokoro", "pocket", "edge"])
    parser.add_argument("--out", type=Path)
    args = parser.parse_args()
    if args.out:
        args.out.mkdir(parents=True, exist_ok=True)
    for name in args.providers:
        asyncio.run(run(name, args.out))


if __name__ == "__main__":
    main()
