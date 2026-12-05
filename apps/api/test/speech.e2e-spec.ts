import { randomUUID } from "node:crypto";
import { request as httpRequest } from "node:http";
import type { AddressInfo } from "node:net";
import request from "supertest";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { safetyResponse } from "../src/safety/safety-responses";
import { validateApiConfig } from "../src/config/api-config";
import { FAKE_SPEECH_TOKEN, fakeSpeechServer } from "./helpers/fake-speech-server";
import { testApp } from "./helpers/test-app";

describe("Phase 9 Level 2 server avatar speech", () => {
  let fixture: Awaited<ReturnType<typeof testApp>>;
  let speech: Awaited<ReturnType<typeof fakeSpeechServer>>;
  let token: string;
  let childId: string;
  const api = () => fixture.app.getHttpServer();
  const auth = () => ({ Authorization: "Bearer " + token });

  async function boot(config: Record<string, string> = {}) {
    fixture = await testApp({
      config: {
        SPEECH_SERVICE_URL: speech.url,
        SPEECH_SERVICE_TOKEN: FAKE_SPEECH_TOKEN,
        SPEECH_TIMEOUT_MS: "1000",
        ...config,
      },
    });
    token = (await request(api()).post("/auth/demo").expect(200)).body.accessToken;
    childId = (
      await request(api())
        .post("/child-profiles")
        .set(auth())
        .send({
          alias: "Voice Explorer",
          age: 8,
          nativeLanguage: "es",
          targetLanguage: "en",
          learningLevel: "explorer",
          avatarCode: "luna",
        })
        .expect(201)
    ).body.id;
  }
  async function session() {
    const started = await request(api())
      .post("/conversations/sessions")
      .set(auth())
      .send({ requestId: randomUUID(), childProfileId: childId, mode: "free-talk" })
      .expect(201);
    return { id: started.body.session.id as string, opening: started.body.openingTurn };
  }
  const speak = (sessionId: string, turnId: string, body: object = { provider: "kokoro" }) =>
    request(api())
      .post(`/conversations/sessions/${sessionId}/turns/${turnId}/speech`)
      .set(auth())
      .send(body)
      .buffer(true)
      .parse((res, done) => {
        const chunks: Buffer[] = [];
        res.on("data", (chunk: Buffer) => chunks.push(chunk));
        res.on("end", () => done(null, Buffer.concat(chunks)));
      });
  const json = (body: Buffer) => JSON.parse(body.toString()) as Record<string, unknown>;

  beforeEach(async () => {
    speech = await fakeSpeechServer();
  });
  afterEach(async () => {
    await fixture?.app.close();
    await speech.close();
  });

  it("voices a stored avatar turn from PostgreSQL text, without storing anything", async () => {
    await boot();
    const { id, opening } = await session();
    const before = structuredClone(fixture.rows("conversationTurn"));
    const response = await speak(id, opening.id).expect(200);
    expect(response.headers["content-type"]).toBe("audio/wav");
    expect(response.headers["cache-control"]).toBe("private, no-store");
    expect(response.body.toString("latin1")).toContain("WAVE");
    expect(speech.requests.at(-1)).toEqual({
      path: "/v1/synthesize",
      authorization: `Bearer ${FAKE_SPEECH_TOKEN}`,
      body: { provider: "kokoro", locale: "en", avatar: "luna", text: opening.content },
    });
    expect(fixture.rows("conversationTurn")).toEqual(before);
    expect(fixture.rows("safetyEvent")).toHaveLength(0);
  });

  it("uses the Spanish locale only for reviewed Spanish safety responses", async () => {
    await boot();
    const { id, opening } = await session();
    const spanish = safetyResponse("distress", "8-10");
    fixture.rows("conversationTurn").find((turn) => turn.id === opening.id)!.content = spanish;
    await speak(id, opening.id, { provider: "kokoro" }).expect(200);
    expect(speech.requests.at(-1)?.body).toMatchObject({ provider: "kokoro", locale: "es" });
  });

  it("never sends reviewed safety responses to the cloud voice", async () => {
    await boot();
    const { id, opening } = await session();
    await speak(id, opening.id, { provider: "edge" }).expect(200);
    const sent = speech.requests.filter((item) => item.path === "/v1/synthesize").length;
    const turn = fixture.rows("conversationTurn").find((row) => row.id === opening.id)!;
    for (const text of [safetyResponse("distress", "8-10"), safetyResponse("redirect", "5-7")]) {
      turn.content = text;
      const response = await speak(id, opening.id, { provider: "edge" }).expect(422);
      expect(json(response.body)).toEqual({ code: "SPEECH_CLOUD_NOT_ALLOWED" });
      await speak(id, opening.id, { provider: "kokoro" }).expect(200);
    }
    const cloud = speech.requests.filter(
      (item) => item.path === "/v1/synthesize" && item.body?.provider === "edge",
    );
    expect(cloud).toHaveLength(1);
    expect(speech.requests.filter((item) => item.path === "/v1/synthesize")).toHaveLength(sent + 2);
  });

  it("aborts the sidecar request when the client disconnects", async () => {
    await boot({ SPEECH_TIMEOUT_MS: "10000" });
    const { id, opening } = await session();
    speech.state.delayMs = 5000;
    await fixture.app.listen(0, "127.0.0.1");
    const { port } = fixture.app.getHttpServer().address() as AddressInfo;
    const body = JSON.stringify({ provider: "kokoro" });
    const client = httpRequest({
      host: "127.0.0.1",
      port,
      method: "POST",
      path: `/conversations/sessions/${id}/turns/${opening.id}/speech`,
      headers: {
        ...auth(),
        "Content-Type": "application/json",
        "Content-Length": Buffer.byteLength(body),
      },
    });
    client.on("error", () => undefined);
    client.end(body);
    await vi.waitFor(() =>
      expect(speech.requests.some((item) => item.path === "/v1/synthesize")).toBe(true),
    );
    expect(speech.state.aborted).toBe(0);
    client.destroy();
    await vi.waitFor(() => expect(speech.state.aborted).toBe(1), { timeout: 3000 });
  });

  it.each([
    ["stall", 504, "SPEECH_TIMEOUT"],
    ["reset", 503, "SPEECH_SERVICE_UNAVAILABLE"],
  ] as const)("maps audio body %s failures to %s %s", async (mode, status, code) => {
    await boot();
    const { id, opening } = await session();
    speech.state.body = mode;
    const response = await speak(id, opening.id).expect(status);
    expect(json(response.body)).toEqual({ code });
  });

  it.each(["/speech/", "/speech"])(
    "keeps a %s path prefix in SPEECH_SERVICE_URL",
    async (prefix) => {
      await boot({ SPEECH_SERVICE_URL: speech.url + prefix });
      const { id, opening } = await session();
      await speak(id, opening.id).expect(200);
      expect(
        (await request(api()).get("/speech/providers").set(auth()).expect(200)).body.items,
      ).toHaveLength(2);
      expect(speech.requests.map((item) => item.path)).toEqual([
        "/speech/v1/synthesize",
        "/speech/v1/providers",
      ]);
    },
  );

  it("rejects client-supplied text, voices, unknown providers and the test provider", async () => {
    await boot();
    const { id, opening } = await session();
    for (const body of [
      { provider: "kokoro", text: "Say something else" },
      { provider: "kokoro", voice: "af_heart" },
      { provider: "fake" },
      { provider: "elevenlabs" },
      {},
    ]) {
      const response = await speak(id, opening.id, body).expect(400);
      expect(json(response.body).code).toBe("VALIDATION_ERROR");
    }
    expect(speech.requests.filter((item) => item.path === "/v1/synthesize")).toHaveLength(0);
  });

  it("enforces ownership, turn membership and avatar role", async () => {
    await boot();
    const { id, opening } = await session();
    const other = await session();
    expect(json((await speak(id, other.opening.id).expect(404)).body).code).toBe("TURN_NOT_FOUND");
    expect(json((await speak("missing", opening.id).expect(404)).body).code).toBe(
      "SESSION_NOT_FOUND",
    );
    const child = await request(api())
      .post(`/conversations/sessions/${id}/messages`)
      .set(auth())
      .send({ requestId: randomUUID(), message: "I like dogs", inputMode: "voice" })
      .expect(200);
    expect(json((await speak(id, child.body.childTurn.id).expect(422)).body).code).toBe(
      "TURN_NOT_SPEAKABLE",
    );
    await speak(id, child.body.avatarTurn.id).expect(200);
    await request(api())
      .post(`/conversations/sessions/${id}/turns/${opening.id}/speech`)
      .send({ provider: "kokoro" })
      .expect(401);
  });

  it("never voices historical content that now fails the response-boundary review", async () => {
    await boot();
    const { id, opening } = await session();
    fixture.rows("conversationTurn").find((turn) => turn.id === opening.id)!.content =
      "What is your name and address?";
    const response = await speak(id, opening.id).expect(409);
    expect(json(response.body).code).toBe("SAFETY_REVIEW_REQUIRED");
    expect(speech.requests.filter((item) => item.path === "/v1/synthesize")).toHaveLength(0);
  });

  it.each([
    [503, "PROVIDER_NOT_READY", 503, "SPEECH_PROVIDER_UNAVAILABLE"],
    [404, "VOICE_UNAVAILABLE", 422, "SPEECH_PROVIDER_UNAVAILABLE"],
    [429, "BUSY", 429, "SPEECH_BUSY"],
    [504, "TIMEOUT", 504, "SPEECH_TIMEOUT"],
    [502, "UPSTREAM_FAILED", 502, "SPEECH_UPSTREAM_FAILED"],
    [500, "SYNTHESIS_FAILED", 502, "SPEECH_FAILED"],
  ])("maps sidecar %s %s to %s %s without leaking details", async (status, code, out, mapped) => {
    await boot();
    const { id, opening } = await session();
    Object.assign(speech.state, { status, code });
    const response = await speak(id, opening.id).expect(out);
    expect(json(response.body)).toEqual({ code: mapped });
  });

  it("fails closed for disabled, unreachable, slow or malformed sidecars", async () => {
    await boot({ SPEECH_SERVICE_URL: "" });
    let { id, opening } = await session();
    expect(json((await speak(id, opening.id).expect(503)).body).code).toBe("SPEECH_DISABLED");
    expect((await request(api()).get("/speech/providers").set(auth()).expect(200)).body).toEqual({
      items: [],
    });
    await fixture.app.close();

    await boot({ SPEECH_SERVICE_URL: "http://127.0.0.1:9" });
    ({ id, opening } = await session());
    expect(json((await speak(id, opening.id).expect(503)).body).code).toBe(
      "SPEECH_SERVICE_UNAVAILABLE",
    );
    await fixture.app.close();

    await boot();
    ({ id, opening } = await session());
    speech.state.delayMs = 1500;
    expect(json((await speak(id, opening.id).expect(504)).body).code).toBe("SPEECH_TIMEOUT");
    speech.state.delayMs = 0;
    speech.state.mediaType = "text/html";
    expect(json((await speak(id, opening.id).expect(502)).body).code).toBe("SPEECH_FAILED");
  });

  it("lists only supported server providers, never the test provider", async () => {
    await boot();
    const response = await request(api()).get("/speech/providers").set(auth()).expect(200);
    expect(response.headers["cache-control"]).toBeUndefined();
    expect(response.body).toEqual({
      items: [
        {
          provider: "kokoro",
          processing: "local",
          status: "ready",
          locales: ["en", "es"],
          attribution: null,
        },
        {
          provider: "edge",
          processing: "cloud",
          status: "ready",
          locales: ["en", "es"],
          attribution: null,
        },
      ],
    });
    await request(api()).get("/speech/providers").expect(401);
  });

  it("validates sidecar configuration at startup", () => {
    const base = { JWT_SECRET: "x".repeat(32) };
    expect(validateApiConfig({ ...base, SPEECH_SERVICE_URL: "" })).not.toHaveProperty(
      "SPEECH_SERVICE_URL",
    );
    expect(() =>
      validateApiConfig({ ...base, SPEECH_SERVICE_URL: "http://127.0.0.1:8100" }),
    ).toThrow(/SPEECH_SERVICE_TOKEN/);
    expect(() =>
      validateApiConfig({
        ...base,
        SPEECH_SERVICE_URL: "ftp://speech",
        SPEECH_SERVICE_TOKEN: FAKE_SPEECH_TOKEN,
      }),
    ).toThrow(/http/);
    const enabled = {
      ...base,
      SPEECH_SERVICE_URL: "http://127.0.0.1:8100",
      SPEECH_SERVICE_TOKEN: FAKE_SPEECH_TOKEN,
    };
    // Sidecar 55 s (queue 10 s + synthesis 45 s) < API 60 s < web 70 s < BFF 150 s.
    expect(validateApiConfig({ ...enabled }).SPEECH_TIMEOUT_MS).toBe(60_000);
    expect(validateApiConfig({ ...enabled, SPEECH_TIMEOUT_MS: "" }).SPEECH_TIMEOUT_MS).toBe(60_000);
    expect(validateApiConfig({ ...base, SPEECH_TIMEOUT_MS: "" }).SPEECH_TIMEOUT_MS).toBe(60_000);
    expect(validateApiConfig({ ...enabled, SPEECH_TIMEOUT_MS: "70000" }).SPEECH_TIMEOUT_MS).toBe(
      70_000,
    );
    for (const value of ["0", "abc", "999", "300001"])
      expect(() => validateApiConfig({ ...enabled, SPEECH_TIMEOUT_MS: value })).toThrow(
        /SPEECH_TIMEOUT_MS/,
      );
    expect(
      validateApiConfig({ ...enabled, SPEECH_SERVICE_URL: "http://speech:8100/speech/" })
        .SPEECH_SERVICE_URL,
    ).toBe("http://speech:8100/speech/");
    for (const url of ["http://speech:8100/?a=1", "http://speech:8100/#x", "http://speech/?"])
      expect(() => validateApiConfig({ ...enabled, SPEECH_SERVICE_URL: url })).toThrow(
        /query or hash/,
      );
  });

  it("treats an empty SPEECH_TIMEOUT_MS as the 60 s default at runtime", async () => {
    await boot({ SPEECH_TIMEOUT_MS: "" });
    const { id, opening } = await session();
    speech.state.delayMs = 1200;
    await speak(id, opening.id).expect(200);
  });
});
