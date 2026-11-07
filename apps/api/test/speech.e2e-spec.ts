import { randomUUID } from "node:crypto";
import request from "supertest";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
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
    await speak(id, opening.id, { provider: "edge" }).expect(200);
    expect(speech.requests.at(-1)?.body).toMatchObject({ provider: "edge", locale: "es" });
  });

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
    expect(
      validateApiConfig({
        ...base,
        SPEECH_SERVICE_URL: "http://127.0.0.1:8100",
        SPEECH_SERVICE_TOKEN: FAKE_SPEECH_TOKEN,
      }).SPEECH_TIMEOUT_MS,
    ).toBe(50_000);
  });
});
