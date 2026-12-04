from __future__ import annotations

import asyncio
import hmac
from contextlib import asynccontextmanager
from typing import Annotated, Literal

import anyio
from fastapi import FastAPI, Header, Request
from fastapi.exceptions import RequestValidationError
from fastapi.responses import JSONResponse, Response
from pydantic import BaseModel, ConfigDict, Field

from .catalog import PROVIDER_INFO, resolve, voices
from .config import Settings
from .providers import build_providers
from .providers.base import Provider, ProviderError

NO_STORE = {"Cache-Control": "no-store", "X-Content-Type-Options": "nosniff"}


class SynthesisRequest(BaseModel):
    model_config = ConfigDict(extra="forbid", str_strip_whitespace=False)
    provider: Literal["kokoro", "pocket", "edge", "fake"]
    locale: Literal["en", "es"]
    avatar: str = Field(pattern=r"^[a-z0-9-]{1,32}$")
    text: str = Field(min_length=1, max_length=2000)


def error(code: str, status: int) -> JSONResponse:
    return JSONResponse({"code": code}, status_code=status, headers=NO_STORE)


def consume_outcome(task: asyncio.Future) -> None:
    """Retrieve the outcome of work abandoned after a timeout.

    Without this, a late failure is logged by asyncio as "Task exception was never
    retrieved". The exception itself is deliberately discarded: it may mention reply text.
    """
    if not task.cancelled():
        task.exception()


def create_app(settings: Settings, providers: dict[str, Provider] | None = None) -> FastAPI:
    registry = build_providers(settings) if providers is None else providers
    slots = asyncio.Semaphore(settings.max_concurrency)

    @asynccontextmanager
    async def lifespan(_: FastAPI):
        for provider in registry.values():
            # Loading may take seconds for local models; never downloads Kokoro files.
            await anyio.to_thread.run_sync(provider.load)
        yield

    app = FastAPI(
        title="TalkyTown speech",
        lifespan=lifespan,
        docs_url=None,
        redoc_url=None,
        openapi_url=None,
    )

    def authorized(header: str | None) -> bool:
        expected = f"Bearer {settings.token}"
        return header is not None and hmac.compare_digest(header.encode(), expected.encode())

    @app.exception_handler(RequestValidationError)
    async def invalid(_: Request, __: RequestValidationError) -> JSONResponse:
        # Never echo the body: it may contain avatar reply text.
        return error("INVALID_REQUEST", 400)

    @app.get("/health")
    async def health() -> JSONResponse:
        return JSONResponse({"status": "ok"}, headers=NO_STORE)

    @app.get("/v1/providers")
    async def provider_list(
        authorization: Annotated[str | None, Header()] = None,
    ) -> JSONResponse:
        if not authorized(authorization):
            return error("UNAUTHORIZED", 401)
        items = []
        for name, provider in registry.items():
            info = PROVIDER_INFO[name]
            items.append(
                {
                    "provider": name,
                    "processing": info.processing,
                    "status": provider.status(),
                    "reason": provider.reason(),
                    "locales": sorted({v.locale for v in voices(name)}),
                    "attribution": info.attribution,
                }
            )
        return JSONResponse({"items": items}, headers=NO_STORE)

    @app.post("/v1/synthesize")
    async def synthesize(
        body: SynthesisRequest,
        request: Request,
        authorization: Annotated[str | None, Header()] = None,
    ) -> Response:
        if not authorized(authorization):
            return error("UNAUTHORIZED", 401)
        provider = registry.get(body.provider)
        if provider is None:
            return error("PROVIDER_DISABLED", 404)
        voice = resolve(body.provider, body.locale, body.avatar)
        if voice is None:
            return error("VOICE_UNAVAILABLE", 404)
        if provider.status() != "ready":
            return error("PROVIDER_NOT_READY", 503)
        try:
            await asyncio.wait_for(slots.acquire(), settings.queue_s)
        except TimeoutError:
            return error("BUSY", 429)
        if await request.is_disconnected():
            # The API gave up while this request queued: free the only CPU slot at once.
            slots.release()
            return error("CLIENT_CLOSED", 499)

        async def run():
            try:
                if provider.blocking:
                    sync = provider.synthesize_sync  # type: ignore[attr-defined]
                    return await anyio.to_thread.run_sync(sync, body.text, voice)
                return await provider.synthesize(body.text, voice)
            finally:
                # Released only when the work really ends, even after a client timeout.
                slots.release()

        task = asyncio.ensure_future(run())
        try:
            audio = await asyncio.wait_for(asyncio.shield(task), settings.timeout_s)
        except TimeoutError:
            task.add_done_callback(consume_outcome)
            if not provider.blocking:
                task.cancel()
            return error("TIMEOUT", 504)
        except ProviderError as failure:
            return error(failure.code, failure.status)
        except Exception:  # noqa: BLE001
            return error("SYNTHESIS_FAILED", 500)
        return Response(
            audio.data,
            media_type=audio.media_type,
            headers={**NO_STORE, "X-Speech-Provider": body.provider},
        )

    return app
