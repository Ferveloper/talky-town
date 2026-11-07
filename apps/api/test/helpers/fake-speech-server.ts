import { createServer } from "node:http";
import type { AddressInfo } from "node:net";

export const FAKE_SPEECH_TOKEN = "speech-test-token-with-at-least-32-characters";

/** Implements the apps/speech HTTP contract with deterministic tiny WAV responses. */
export async function fakeSpeechServer() {
  const requests: { path: string; authorization?: string; body?: Record<string, unknown> }[] = [];
  const state = {
    status: 200,
    code: "",
    mediaType: "audio/wav",
    delayMs: 0,
    providers: [
      { provider: "kokoro", processing: "local", status: "ready", locales: ["en", "es"] },
      { provider: "edge", processing: "cloud", status: "ready", locales: ["en", "es"] },
      { provider: "fake", processing: "test", status: "ready", locales: ["en"] },
    ] as Record<string, unknown>[],
  };
  const server = createServer(async (req, res) => {
    let raw = "";
    for await (const chunk of req) raw += chunk.toString();
    requests.push({
      path: req.url!,
      authorization: req.headers.authorization,
      body: raw ? (JSON.parse(raw) as Record<string, unknown>) : undefined,
    });
    if (state.delayMs) await new Promise((resolve) => setTimeout(resolve, state.delayMs));
    if (res.destroyed) return;
    if (req.headers.authorization !== `Bearer ${FAKE_SPEECH_TOKEN}`) {
      res.writeHead(401, { "Content-Type": "application/json" });
      res.end(JSON.stringify({ code: "UNAUTHORIZED" }));
      return;
    }
    if (req.url === "/v1/providers") {
      res.writeHead(200, { "Content-Type": "application/json" });
      res.end(JSON.stringify({ items: state.providers }));
      return;
    }
    if (state.status !== 200) {
      res.writeHead(state.status, { "Content-Type": "application/json" });
      res.end(JSON.stringify({ code: state.code, detail: "raw sidecar detail" }));
      return;
    }
    const audio = Buffer.from("RIFF\x24\x00\x00\x00WAVEfmt fake-audio", "latin1");
    res.writeHead(200, { "Content-Type": state.mediaType, "Content-Length": audio.length });
    res.end(audio);
  });
  await new Promise<void>((resolve) => server.listen(0, "127.0.0.1", resolve));
  const { port } = server.address() as AddressInfo;
  return {
    url: `http://127.0.0.1:${port}`,
    requests,
    state,
    close: () => new Promise<void>((resolve) => server.close(() => resolve())),
  };
}
