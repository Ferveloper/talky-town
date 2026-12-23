#!/usr/bin/env bash
# Shrinks the captured PNGs in place by quantizing them to a 160-colour palette (needs ffmpeg).
set -euo pipefail
dir="${1:-docs/screenshots}"
command -v ffmpeg >/dev/null || { echo "ffmpeg is required" >&2; exit 1; }
for file in "$dir"/*.png; do
  tmp="$(mktemp --suffix=.png)"
  ffmpeg -loglevel error -y -i "$file" \
    -vf "split[a][b];[a]palettegen=max_colors=160:stats_mode=full[p];[b][p]paletteuse=dither=none" \
    -frames:v 1 "$tmp"
  if [ "$(stat -c %s "$tmp")" -lt "$(stat -c %s "$file")" ]; then mv "$tmp" "$file"; else rm "$tmp"; fi
done
