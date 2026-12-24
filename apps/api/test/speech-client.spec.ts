import type { ConfigService } from "@nestjs/config";
import { afterEach, describe, expect, it, vi } from "vitest";
import { validateApiConfig } from "../src/config/api-config";
import { SpeechClient } from "../src/speech/speech-client.service";

const settings: Record<string, unknown> = {
  SPEECH_SERVICE_URL: "http://speech.internal:8100",
  SPEECH_SERVICE_TOKEN: "deterministic-speech-token-at-least-32-chars",
};
const client = (values = settings) =>
  new SpeechClient({ get: (key: string) => values[key] } as unknown as ConfigService);
const answer = (response: Response) => vi.stubGlobal("fetch", vi.fn().mockResolvedValue(response));
const input = { provider: "kokoro", locale: "en", avatar: "luna", text: "Hello" } as const;

afterEach(() => {
  vi.unstubAllGlobals();
});

describe("speech sidecar client", () => {
  it("offers no server voices when the sidecar is off, failing or unreachable", async () => {
    vi.stubGlobal("fetch", vi.fn());
    await expect(client({}).providers()).resolves.toEqual([]);
    expect(fetch).not.toHaveBeenCalled();
    answer(new Response("busy", { status: 503 }));
    await expect(client().providers()).resolves.toEqual([]);
    answer(Response.json({ items: "none" }));
    await expect(client().providers()).resolves.toEqual([]);
    vi.stubGlobal("fetch", vi.fn().mockRejectedValue(new Error("ECONNREFUSED")));
    await expect(client().providers()).resolves.toEqual([]);
  });

  it("lists only known providers that say where the text is processed", async () => {
    answer(
      Response.json({
        items: [
          null,
          "kokoro",
          { provider: "fake", processing: "local", status: "ready", locales: ["en"] },
          { provider: "pocket", processing: "somewhere", status: "ready", locales: ["en"] },
          { provider: "kokoro", processing: "local", status: "loading", locales: "en" },
          {
            provider: "edge",
            processing: "cloud",
            status: "ready",
            locales: ["en", "fr", "es"],
            attribution: "x".repeat(300),
          },
        ],
      }),
    );
    await expect(client().providers()).resolves.toEqual([
      {
        provider: "kokoro",
        processing: "local",
        status: "unavailable",
        locales: [],
        attribution: null,
      },
      {
        provider: "edge",
        processing: "cloud",
        status: "ready",
        locales: ["en", "es"],
        attribution: "x".repeat(200),
      },
    ]);
  });

  it("turns unusable synthesis answers into a controlled code", async () => {
    const failed = { status: 502, response: { code: "SPEECH_FAILED" } };
    answer(new Response("<html>private</html>", { status: 500 }));
    await expect(client().synthesize(input)).rejects.toMatchObject(failed);
    answer(new Response("", { headers: { "content-type": "audio/wav" } }));
    await expect(client().synthesize(input)).rejects.toMatchObject(failed);
    answer(new Response("text", { headers: { "content-type": "text/plain" } }));
    await expect(client().synthesize(input)).rejects.toMatchObject(failed);
  });

  it("refuses to start with an address that is not a URL", () => {
    expect(() =>
      validateApiConfig({ JWT_SECRET: "x".repeat(32), SPEECH_SERVICE_URL: "speech:port" }),
    ).toThrow("SPEECH_SERVICE_URL must be an http(s) URL");
    expect(() =>
      validateApiConfig({ JWT_SECRET: "x".repeat(32), SPEECH_SERVICE_URL: "not a url" }),
    ).toThrow("SPEECH_SERVICE_URL must be an http(s) URL.");
  });
});
