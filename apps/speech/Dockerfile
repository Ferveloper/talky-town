# Optional TalkyTown speech sidecar: Kokoro (local CPU) + optional edge-tts.
# Pocket TTS is not baked in: its gated weights need an operator HF token (see docs).
FROM python:3.12-slim
COPY --from=ghcr.io/astral-sh/uv:0.12.5 /uv /usr/local/bin/uv
WORKDIR /app
ENV UV_LINK_MODE=copy UV_PROJECT_ENVIRONMENT=/opt/venv PATH="/opt/venv/bin:$PATH"
COPY pyproject.toml uv.lock .python-version ./
RUN uv sync --locked --no-dev --extra kokoro --extra edge
COPY talkytown_speech ./talkytown_speech
COPY scripts ./scripts
RUN useradd --system --uid 10001 speech && mkdir -p /models && chown speech /models
USER speech
ENV SPEECH_HOST=0.0.0.0 SPEECH_PORT=8100 SPEECH_MODELS_DIR=/models
EXPOSE 8100
CMD ["python", "-m", "talkytown_speech"]
