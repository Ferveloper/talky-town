import request from "supertest";
import { afterEach, describe, expect, it } from "vitest";
import { apiDocsEnabled, validateApiConfig } from "../src/config/api-config";
import { hashPassword } from "../src/auth/password-hash";
import { testApp } from "./helpers/test-app";

const base = { JWT_SECRET: "test-secret-with-at-least-32-characters" };
let hash: string;
const withApp = async (config: Record<string, string>) => {
  const fixture = await testApp({ config });
  opened.push(fixture.app);
  return request(fixture.app.getHttpServer());
};
const opened: { close(): Promise<void> }[] = [];
afterEach(async () => {
  await Promise.all(opened.splice(0).map((app) => app.close()));
});

describe("demo login modes", () => {
  it("open mode keeps the passwordless flow and rejects any body", async () => {
    const api = await withApp({});
    expect((await api.get("/auth/demo/mode").expect(200)).body).toEqual({ mode: "open" });
    expect((await api.post("/auth/demo").expect(200)).body).toMatchObject({
      tokenType: "Bearer",
      user: { role: "adult" },
    });
    expect((await api.post("/auth/demo").send({}).expect(200)).body.accessToken).toBeTruthy();
    expect((await api.post("/auth/demo").send({ password: "x" }).expect(400)).body.code).toBe(
      "VALIDATION_ERROR",
    );
    expect((await api.post("/auth/demo").send({ extra: 1 }).expect(400)).body.code).toBe(
      "VALIDATION_ERROR",
    );
  });

  it("password mode accepts the demo email and password only", async () => {
    hash = await hashPassword("Sunny-Meadow-42");
    const api = await withApp({
      DEMO_AUTH_MODE: "password",
      DEMO_PASSWORD_HASH: hash,
    });
    expect((await api.get("/auth/demo/mode").expect(200)).body).toEqual({ mode: "password" });
    const ok = await api
      .post("/auth/demo")
      .send({ email: " Demo@TalkyTown.local ", password: "Sunny-Meadow-42" })
      .expect(200);
    expect(ok.body).toMatchObject({ tokenType: "Bearer", expiresIn: 7200 });
    expect(JSON.stringify(ok.body)).not.toContain(hash);
  });

  it("checks the email against DEMO_USER_EMAIL, not a fixed address", async () => {
    const api = await withApp({
      DEMO_AUTH_MODE: "password",
      DEMO_PASSWORD_HASH: await hashPassword("pw"),
      DEMO_USER_EMAIL: "evaluator@talkytown.local",
    });
    await api
      .post("/auth/demo")
      .send({ email: "demo@talkytown.local", password: "pw" })
      .expect(401);
    // Credentials pass; this memory database only seeds the default adult.
    await api
      .post("/auth/demo")
      .send({ email: "evaluator@talkytown.local", password: "pw" })
      .expect(503);
  });

  it("answers wrong email, wrong password and missing fields with one generic 401", async () => {
    hash = await hashPassword("Sunny-Meadow-42");
    const api = await withApp({ DEMO_AUTH_MODE: "password", DEMO_PASSWORD_HASH: hash });
    const email = "demo@talkytown.local";
    const attempts = [
      { email, password: "wrong-password" },
      { email: "someone-else@talkytown.local", password: "Sunny-Meadow-42" },
      { email: "someone-else@talkytown.local", password: "wrong-password" },
      { email },
      { password: "Sunny-Meadow-42" },
    ];
    const bodies = [];
    for (const attempt of attempts) {
      const response = await api.post("/auth/demo").send(attempt).expect(401);
      bodies.push(response.body);
    }
    for (const body of bodies) expect(body).toEqual({ code: "INVALID_CREDENTIALS" });
    expect((await api.post("/auth/demo").expect(401)).body).toEqual({
      code: "INVALID_CREDENTIALS",
    });
  });

  it("validates the body shape in password mode", async () => {
    const api = await withApp({
      DEMO_AUTH_MODE: "password",
      DEMO_PASSWORD_HASH: await hashPassword("pw"),
    });
    for (const body of [
      { email: "demo@talkytown.local", password: 12 },
      { email: "demo@talkytown.local", password: "" },
      { email: "demo@talkytown.local", password: "x".repeat(257) },
      { email: "demo@talkytown.local", password: "pw", extra: true },
    ])
      expect((await api.post("/auth/demo").send(body).expect(400)).body.code).toBe(
        "VALIDATION_ERROR",
      );
  });

  it("never lets a missing stored hash through", async () => {
    const api = await withApp({ DEMO_AUTH_MODE: "password" });
    await api
      .post("/auth/demo")
      .send({ email: "demo@talkytown.local", password: "anything" })
      .expect(401);
  });

  it("DEMO_AUTH_ENABLED=false still disables the login in both modes", async () => {
    const configs: Record<string, string>[] = [
      { DEMO_AUTH_ENABLED: "false" },
      { DEMO_AUTH_ENABLED: "false", DEMO_AUTH_MODE: "password" },
    ];
    for (const config of configs) await (await withApp(config)).post("/auth/demo").expect(404);
  });
});

describe("demo auth and operations configuration", () => {
  it("defaults to open outside production", () => {
    expect(validateApiConfig({ ...base }).DEMO_AUTH_MODE).toBe("open");
    expect(validateApiConfig({ ...base, DEMO_AUTH_MODE: "" }).DEMO_AUTH_MODE).toBe("open");
    expect(validateApiConfig({ ...base, NODE_ENV: "development" }).DEMO_AUTH_MODE).toBe("open");
  });

  it("rejects unknown modes and a password mode without a valid hash", async () => {
    expect(() => validateApiConfig({ ...base, DEMO_AUTH_MODE: "magic" })).toThrow(
      /open or password/,
    );
    for (const DEMO_PASSWORD_HASH of [undefined, "", "hunter2", "scrypt$1$1$1$a$b"])
      expect(() =>
        validateApiConfig({ ...base, DEMO_AUTH_MODE: "password", DEMO_PASSWORD_HASH }),
      ).toThrow(/DEMO_PASSWORD_HASH/);
    const valid = validateApiConfig({
      ...base,
      DEMO_AUTH_MODE: "password",
      DEMO_PASSWORD_HASH: await hashPassword("pw"),
      NODE_ENV: "production",
    });
    expect(valid.DEMO_AUTH_MODE).toBe("password");
  });

  it("refuses an open production demo unless it is explicit and acknowledged as unsafe", () => {
    const production = { ...base, NODE_ENV: "production" };
    expect(() => validateApiConfig(production)).toThrow(/unsafe/);
    expect(() => validateApiConfig({ ...production, DEMO_AUTH_MODE: "open" })).toThrow(/unsafe/);
    expect(() =>
      validateApiConfig({ ...production, DEMO_AUTH_ALLOW_OPEN_IN_PRODUCTION: "true" }),
    ).toThrow(/unsafe/);
    expect(() =>
      validateApiConfig({
        ...production,
        DEMO_AUTH_MODE: "open",
        DEMO_AUTH_ALLOW_OPEN_IN_PRODUCTION: "false",
      }),
    ).toThrow(/unsafe/);
    expect(
      validateApiConfig({
        ...production,
        DEMO_AUTH_MODE: "open",
        DEMO_AUTH_ALLOW_OPEN_IN_PRODUCTION: "true",
      }).DEMO_AUTH_MODE,
    ).toBe("open");
    expect(() =>
      validateApiConfig({ ...production, DEMO_AUTH_ALLOW_OPEN_IN_PRODUCTION: "yes" }),
    ).toThrow(/true or false/);
  });

  it("derives API_DOCS_ENABLED from NODE_ENV unless set", () => {
    expect(apiDocsEnabled(undefined, "development")).toBe(true);
    expect(apiDocsEnabled(undefined, undefined)).toBe(true);
    expect(apiDocsEnabled("", "test")).toBe(true);
    expect(apiDocsEnabled(undefined, "production")).toBe(false);
    expect(apiDocsEnabled("true", "production")).toBe(true);
    expect(apiDocsEnabled("false", "development")).toBe(false);
    expect(validateApiConfig({ ...base }).API_DOCS_ENABLED).toBe("true");
    expect(() => validateApiConfig({ ...base, API_DOCS_ENABLED: "maybe" })).toThrow(
      /true or false/,
    );
  });

  it("validates rate-limit overrides as positive integers", () => {
    for (const key of [
      "RATE_LIMIT_GLOBAL_PER_MINUTE",
      "RATE_LIMIT_LOGIN_PER_MINUTE",
      "RATE_LIMIT_TURNS_PER_MINUTE",
    ]) {
      expect(() => validateApiConfig({ ...base, [key]: "0" })).toThrow(key);
      expect(() => validateApiConfig({ ...base, [key]: "1.5" })).toThrow(key);
      expect(() => validateApiConfig({ ...base, [key]: "abc" })).toThrow(key);
      expect(() => validateApiConfig({ ...base, [key]: "" })).not.toThrow();
      expect(() => validateApiConfig({ ...base, [key]: "12" })).not.toThrow();
    }
  });
});
