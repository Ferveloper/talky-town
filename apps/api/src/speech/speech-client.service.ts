import { Injectable } from "@nestjs/common";
import { ConfigService } from "@nestjs/config";
import type { ServerSpeechProvider, SpeechProviderInfo } from "@talkytown/shared";
import { serverSpeechProviders } from "@talkytown/shared";
import { fail } from "../common/api-error";
import { DEFAULT_SPEECH_TIMEOUT_MS } from "../config/api-config";

export type SynthesisInput = {
  provider: ServerSpeechProvider;
  locale: "en" | "es";
  avatar: string;
  text: string;
};
export type SynthesizedAudio = { data: Buffer; mediaType: "audio/wav" | "audio/mpeg" };

const MAX_AUDIO_BYTES = 20 * 1024 * 1024;
const mediaTypes = ["audio/wav", "audio/mpeg"] as const;
// Sidecar codes → public codes. Never forward sidecar bodies or reply text.
const failures: Record<string, [number, string]> = {
  PROVIDER_DISABLED: [422, "SPEECH_PROVIDER_UNAVAILABLE"],
  VOICE_UNAVAILABLE: [422, "SPEECH_PROVIDER_UNAVAILABLE"],
  PROVIDER_NOT_READY: [503, "SPEECH_PROVIDER_UNAVAILABLE"],
  BUSY: [429, "SPEECH_BUSY"],
  TIMEOUT: [504, "SPEECH_TIMEOUT"],
  UPSTREAM_FAILED: [502, "SPEECH_UPSTREAM_FAILED"],
};

/** HTTP client for the optional Python speech sidecar (apps/speech). */
@Injectable()
export class SpeechClient {
  constructor(private readonly config: ConfigService) {}

  get enabled() {
    return Boolean(this.config.get<string>("SPEECH_SERVICE_URL"));
  }

  async providers(): Promise<SpeechProviderInfo[]> {
    if (!this.enabled) return [];
    try {
      const response = await this.call("v1/providers", { method: "GET" }, 3000);
      if (!response.ok) return [];
      const body = (await response.json()) as { items?: unknown };
      return Array.isArray(body.items) ? body.items.flatMap(providerInfo) : [];
    } catch {
      return [];
    }
  }

  /**
   * `signal` aborts the sidecar request when the API client goes away, so the sidecar can
   * free its single CPU slot instead of synthesizing audio nobody will hear.
   */
  async synthesize(input: SynthesisInput, signal?: AbortSignal): Promise<SynthesizedAudio> {
    if (!this.enabled) fail(503, "SPEECH_DISABLED");
    const timeout = Number(this.config.get("SPEECH_TIMEOUT_MS") || DEFAULT_SPEECH_TIMEOUT_MS);
    let response: Response;
    try {
      response = await this.call(
        "v1/synthesize",
        {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify(input),
        },
        timeout,
        signal,
      );
    } catch (error) {
      return transportFailure(error, signal);
    }
    if (!response.ok) {
      const code = await response
        .json()
        .then((body: { code?: unknown }) => String(body.code))
        .catch(() => "");
      const [status, publicCode] = failures[code] ?? [502, "SPEECH_FAILED"];
      return fail(status, publicCode);
    }
    const mediaType = response.headers.get("content-type")?.split(";")[0];
    const declared = Number(response.headers.get("content-length") ?? 0);
    if (!mediaTypes.includes(mediaType as never) || declared > MAX_AUDIO_BYTES)
      fail(502, "SPEECH_FAILED");
    let data: Buffer;
    try {
      // The body streams after the headers: a timeout or reset here is a transport failure.
      data = Buffer.from(await response.arrayBuffer());
    } catch (error) {
      return transportFailure(error, signal);
    }
    if (!data.byteLength || data.byteLength > MAX_AUDIO_BYTES) fail(502, "SPEECH_FAILED");
    return { data, mediaType: mediaType as SynthesizedAudio["mediaType"] };
  }

  /** Paths are relative ("v1/...") so a base path prefix such as `/speech/` is preserved. */
  private call(path: string, init: RequestInit, timeoutMs: number, signal?: AbortSignal) {
    const configured = this.config.get<string>("SPEECH_SERVICE_URL")!;
    const base = configured.endsWith("/") ? configured : `${configured}/`;
    const timeout = AbortSignal.timeout(timeoutMs);
    return fetch(new URL(path, base), {
      ...init,
      redirect: "error",
      signal: signal ? AbortSignal.any([timeout, signal]) : timeout,
      headers: {
        ...(init.headers as Record<string, string>),
        Authorization: `Bearer ${this.config.get<string>("SPEECH_SERVICE_TOKEN")}`,
      },
    });
  }
}

function transportFailure(error: unknown, signal?: AbortSignal): never {
  // The API client already left; nobody reads this response.
  if (signal?.aborted) fail(499, "CLIENT_CLOSED");
  if (error instanceof DOMException && error.name === "TimeoutError") fail(504, "SPEECH_TIMEOUT");
  return fail(503, "SPEECH_SERVICE_UNAVAILABLE");
}

function providerInfo(raw: unknown): SpeechProviderInfo[] {
  if (!raw || typeof raw !== "object") return [];
  const item = raw as Record<string, unknown>;
  // The test-only "fake" provider and unknown names are never exposed to the web app.
  if (!serverSpeechProviders.includes(item.provider as ServerSpeechProvider)) return [];
  if (item.processing !== "local" && item.processing !== "cloud") return [];
  const locales = Array.isArray(item.locales)
    ? item.locales.filter((locale): locale is "en" | "es" => locale === "en" || locale === "es")
    : [];
  return [
    {
      provider: item.provider as ServerSpeechProvider,
      processing: item.processing,
      status: item.status === "ready" ? "ready" : "unavailable",
      locales,
      attribution: typeof item.attribution === "string" ? item.attribution.slice(0, 200) : null,
    },
  ];
}
