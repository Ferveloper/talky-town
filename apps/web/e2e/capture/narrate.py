"""Narrates the script of the demo video: one WAV per caption, for CAPTURE_NARRATION.

The voice is a native one from Spain. It comes from edge-tts, the optional cloud provider of the
speech sidecar: unofficial access to Microsoft voices, see ADR 0016. Only the author of the video
runs this, by hand, and it sends nothing but the public script in captions.ts.

  node -p "JSON.stringify(require('./captions.ts').captions)" > script.json
  uv run --no-project --with "edge-tts>=7.3,<8" narrate.py script.json narration/

Needs ffmpeg on PATH.
"""

import argparse
import asyncio
import json
import subprocess
from pathlib import Path

import edge_tts

# Leaves a short breath around each sentence: the recording adds its own pause between two of them.
TRIM = (
    "silenceremove=start_periods=1:start_threshold=-50dB:start_silence=0.05,areverse,"
    "silenceremove=start_periods=1:start_threshold=-50dB:start_silence=0.12,areverse"
)


async def speak(text: str, voice: str, rate: str, output: Path) -> None:
    source = output.with_suffix(".mp3")
    await edge_tts.Communicate(text, voice, rate=rate).save(str(source))
    command = ["ffmpeg", "-nostdin", "-loglevel", "error", "-y", "-i", str(source)]
    subprocess.run([*command, "-af", TRIM, "-ac", "1", "-ar", "48000", str(output)], check=True)
    source.unlink()


async def main() -> None:
    parser = argparse.ArgumentParser(description=__doc__.splitlines()[0])
    parser.add_argument("script", type=Path)
    parser.add_argument("folder", type=Path)
    parser.add_argument("--voice", default="es-ES-XimenaNeural")
    parser.add_argument("--rate", default="-3%", help="speed compared with the voice's own")
    options = parser.parse_args()

    captions = json.loads(options.script.read_text(encoding="utf-8"))
    options.folder.mkdir(parents=True, exist_ok=True)
    for key, caption in captions.items():
        text = caption.get("speech", caption["text"])
        await speak(text, options.voice, options.rate, options.folder / f"{key}.wav")
        print(key)


if __name__ == "__main__":
    asyncio.run(main())
