# Phase 9 Level 2 — Enhanced avatar voices

Server voices are optional. Without them TalkyTown keeps the Level 1 behavior: installed local
browser voices or readable text. See [ADR 0016](../architecture/adr/0016-server-avatar-voices.md).

## Requirements

- [uv](https://docs.astral.sh/uv/) 0.12+ (installs Python 3.12 for `apps/speech` automatically).
- About 1 GB RAM for Kokoro; Pocket TTS additionally needs PyTorch CPU (~1–2 GB RAM).
- No GPU required.

## 1. Configure the shared token

In `.env` (never commit it):

```bash
SPEECH_SERVICE_URL=http://127.0.0.1:8100
SPEECH_SERVICE_TOKEN=<private random value, 32+ characters>
SPEECH_PROVIDERS=kokoro
```

`SPEECH_PROVIDERS` accepts `kokoro`, `pocket` and `edge` (comma-separated). Leave
`SPEECH_SERVICE_URL` empty to disable server voices.

## 2. Kokoro (recommended local voice)

```bash
pnpm speech:models
```

Downloads `kokoro-v1.0.int8.onnx` (92 MB) and `voices-v1.0.bin` (28 MB) from the official
kokoro-onnx release `model-files-v1.0` into `apps/speech/models/` and verifies pinned SHA-256
digests. Nothing downloads when the service starts.

```bash
pnpm speech:dev
```

Starts the sidecar on 127.0.0.1:8100 with the `kokoro` and `edge` extras installed. Then run
`pnpm dev` as usual. With Docker instead:

```bash
docker compose --profile speech up -d --build speech
```

## 3. Pocket TTS (optional local voice, gated weights)

1. Sign in to Hugging Face and accept the conditions on
   [kyutai/pocket-tts](https://huggingface.co/kyutai/pocket-tts) (the model card prohibits voice
   cloning without consent and other misuse).
2. Create a read token and export it as `HF_TOKEN` for the sidecar process only.
3. Install the extra and enable the provider:

```bash
uv --directory apps/speech sync --extra kokoro --extra edge --extra pocket
```

Set `SPEECH_PROVIDERS=kokoro,pocket` and restart. The first start downloads the English and
Spanish models into the Hugging Face cache. TalkyTown only uses catalogue voices (`alba`,
`marius`, `lola`); it never passes audio prompts, so cloning is unreachable.

## 4. Microsoft Edge online (optional, experimental)

Add `edge` to `SPEECH_PROVIDERS`. In **Adultos → Voz del acompañante**, an adult must select
_Microsoft Edge online_ explicitly for the current tab. Reply text then leaves the TalkyTown
server for Microsoft through edge-tts, an unofficial and undocumented access path without SLA
that can fail with HTTP 403 or rate limits. It is never chosen automatically or as a fallback.

## Voice catalogue and licences

| Provider    | Locale | Luna                 | Max                     | Licence                                                 |
| ----------- | ------ | -------------------- | ----------------------- | ------------------------------------------------------- |
| Kokoro      | en     | `af_heart` (grade A) | `am_michael` (grade C+) | Apache-2.0                                              |
| Kokoro      | es     | `ef_dora`            | `em_alex`               | Apache-2.0 (Spanish G2P via espeak-ng)                  |
| Pocket TTS  | en     | `alba`               | `marius`                | Weights CC-BY-4.0; voice licences per kyutai/tts-voices |
| Pocket TTS  | es     | `lola`               | `lola`                  | Weights CC-BY-4.0; voice licence per kyutai/tts-voices  |
| Edge online | en     | `en-US-JennyNeural`  | `en-US-GuyNeural`       | Microsoft proprietary                                   |
| Edge online | es     | `es-ES-ElviraNeural` | `es-ES-AlvaroNeural`    | Microsoft proprietary                                   |

Software: kokoro-onnx MIT, espeak-ng GPL-3.0 (installed dependency), pocket-tts MIT, edge-tts
LGPL-3.0, FastAPI/uvicorn MIT/BSD. Pocket TTS attribution ("Pocket TTS by Kyutai, CC BY 4.0")
is shown next to replies voiced by it. Before redistributing audio or images that include Pocket
voices, confirm each voice's licence on kyutai/tts-voices; a voice without a clear licence must
not be used. Voices are adult-sounding by decision; no child voices are cloned or simulated.

## Privacy

- The browser sends only session and turn identifiers; text comes from PostgreSQL after
  ownership and safety review.
- No audio is stored by TalkyTown. Replay audio lives in browser memory and is revoked on
  navigation, page hide, logout and session expiry.
- Kokoro and Pocket process text on the TalkyTown host. Edge online sends text to Microsoft.
- The sidecar does not log request bodies and returns generic error codes.

## Troubleshooting

| Symptom                                                 | Cause                                            | Fix                                                  |
| ------------------------------------------------------- | ------------------------------------------------ | ---------------------------------------------------- |
| _Kokoro … (no disponible en este servidor)_             | Model files missing or sidecar down              | `pnpm speech:models`, then `pnpm speech:dev`         |
| `SPEECH_SERVICE_TOKEN must have at least 32 characters` | Token missing in `.env`                          | Set the same token for API and sidecar               |
| Pocket unavailable                                      | Gated weights not accepted or `HF_TOKEN` missing | Follow step 3                                        |
| _La voz mejorada falló_ with Edge                       | Microsoft blocked or rate-limited edge-tts       | Use Kokoro or browser voices                         |
| First reply slow                                        | CPU synthesis                                    | Expected ~1–2 s for short replies on a 4-core laptop |
