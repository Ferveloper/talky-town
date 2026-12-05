// Browser-acceptance stand-in for apps/speech: same HTTP contract, no models, no network.
// Providers start unavailable so Level 1 browser-voice journeys stay unchanged; the server
// voice spec enables them through the loopback-only /__state control endpoint.
const { createServer } = require("node:http");

const TOKEN = process.env.SPEECH_SERVICE_TOKEN || "";
const initial = () => ({ ready: [], fail: "", delayMs: 0, requests: [] });
let state = initial();

function wav(seconds = 1.5, rate = 8000) {
  const frames = Math.round(seconds * rate);
  const header = Buffer.alloc(44);
  header.write("RIFF", 0);
  header.writeUInt32LE(36 + frames * 2, 4);
  header.write("WAVEfmt ", 8);
  header.writeUInt32LE(16, 16);
  header.writeUInt16LE(1, 20);
  header.writeUInt16LE(1, 22);
  header.writeUInt32LE(rate, 24);
  header.writeUInt32LE(rate * 2, 28);
  header.writeUInt16LE(2, 32);
  header.writeUInt16LE(16, 34);
  header.write("data", 36);
  header.writeUInt32LE(frames * 2, 40);
  return Buffer.concat([header, Buffer.alloc(frames * 2)]);
}
const json = (res, status, body) => {
  res.writeHead(status, { "Content-Type": "application/json", "Cache-Control": "no-store" });
  res.end(JSON.stringify(body));
};

createServer(async (req, res) => {
  let raw = "";
  for await (const chunk of req) raw += chunk;
  if (req.url === "/health") return json(res, 200, { status: "ok" });
  if (req.url === "/__state") {
    if (req.method === "POST") state = { ...initial(), ...JSON.parse(raw || "{}") };
    return json(res, 200, state);
  }
  if (req.headers.authorization !== `Bearer ${TOKEN}`)
    return json(res, 401, { code: "UNAUTHORIZED" });
  if (req.url === "/v1/providers")
    return json(res, 200, {
      items: ["kokoro", "pocket", "edge"].map((provider) => ({
        provider,
        processing: provider === "edge" ? "cloud" : "local",
        status: state.ready.includes(provider) ? "ready" : "unavailable",
        reason: null,
        locales: provider === "pocket" ? ["en"] : ["en", "es"],
        attribution:
          provider === "pocket"
            ? "Pocket TTS by Kyutai, CC BY 4.0 · Alba voice by Alba MacKenna, CC BY 4.0"
            : null,
      })),
    });
  if (req.url === "/v1/synthesize" && req.method === "POST") {
    const body = JSON.parse(raw);
    state.requests.push(body);
    if (state.delayMs) await new Promise((resolve) => setTimeout(resolve, state.delayMs));
    if (state.fail) return json(res, 503, { code: state.fail });
    const audio = wav();
    res.writeHead(200, {
      "Content-Type": "audio/wav",
      "Content-Length": audio.length,
      "Cache-Control": "no-store",
    });
    return res.end(audio);
  }
  return json(res, 404, { code: "NOT_FOUND" });
}).listen(3102, "127.0.0.1");
