"""Explicit, verified download of local speech model files.

Usage: uv run python scripts/download_models.py kokoro

Files come from the official kokoro-onnx GitHub release `model-files-v1.0` and are verified
against pinned SHA-256 digests before being moved into place. Nothing downloads at service
start. Pocket TTS weights are gated on Hugging Face and are fetched by pocket-tts itself after
the operator accepts the model terms (see docs/setup/phase9-enhanced-voices.md).
"""

from __future__ import annotations

import argparse
import hashlib
import sys
import urllib.request
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parent.parent))
from talkytown_speech.config import DEFAULT_MODELS_DIR  # noqa: E402

RELEASE = "https://github.com/thewh1teagle/kokoro-onnx/releases/download/model-files-v1.0/"
FILES = {
    "kokoro-v1.0.int8.onnx": (
        92361271,
        "6e742170d309016e5891a994e1ce1559c702a2ccd0075e67ef7157974f6406cb",
    ),
    "voices-v1.0.bin": (
        28214398,
        "bca610b8308e8d99f32e6fe4197e7ec01679264efed0cac9140fe9c29f1fbf7d",
    ),
}


def fetch(name: str, target_dir: Path) -> None:
    size, digest = FILES[name]
    target = target_dir / name
    if target.is_file() and sha256(target) == digest:
        print(f"ok  {name} (already verified)")
        return
    partial = target.with_suffix(target.suffix + ".part")
    print(f"get {name} ({size / 1_000_000:.0f} MB)")
    try:
        with urllib.request.urlopen(RELEASE + name, timeout=60) as response:  # noqa: S310
            with partial.open("wb") as output:
                while chunk := response.read(1 << 20):
                    output.write(chunk)
    except BaseException:
        # Network error, timeout or Ctrl+C: never leave a truncated file behind.
        partial.unlink(missing_ok=True)
        raise
    actual = sha256(partial)
    if partial.stat().st_size != size or actual != digest:
        partial.unlink(missing_ok=True)
        raise SystemExit(f"Checksum mismatch for {name}: {actual}")
    partial.replace(target)
    print(f"ok  {name}")


def sha256(path: Path) -> str:
    digest = hashlib.sha256()
    with path.open("rb") as source:
        while chunk := source.read(1 << 20):
            digest.update(chunk)
    return digest.hexdigest()


def main() -> None:
    parser = argparse.ArgumentParser()
    parser.add_argument("model", choices=["kokoro"])
    parser.add_argument("--dir", type=Path, default=DEFAULT_MODELS_DIR)
    args = parser.parse_args()
    args.dir.mkdir(parents=True, exist_ok=True)
    fetch("kokoro-v1.0.int8.onnx", args.dir)
    fetch("voices-v1.0.bin", args.dir)


if __name__ == "__main__":
    main()
