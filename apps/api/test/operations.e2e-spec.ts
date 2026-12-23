import "reflect-metadata";
import { ConfigModule } from "@nestjs/config";
import { Controller, Get, Req } from "@nestjs/common";
import { Test } from "@nestjs/testing";
import request from "supertest";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { AppModule } from "../src/app.module";
import { configureApp } from "../src/configure-app";
import { RATE_LIMIT_DEFAULTS, rateLimit } from "../src/config/rate-limits";
import { PrismaService } from "../src/prisma/prisma.service";
import { testApp } from "./helpers/test-app";

const opened: { close(): Promise<void> }[] = [];
const saved = { ...process.env };
const keys = [
  "RATE_LIMIT_GLOBAL_PER_MINUTE",
  "RATE_LIMIT_LOGIN_PER_MINUTE",
  "RATE_LIMIT_TURNS_PER_MINUTE",
] as const;
beforeEach(() => {
  // ConfigModule writes the derived default into process.env when AppModule loads.
  delete process.env.API_DOCS_ENABLED;
  for (const key of keys) process.env[key] = saved[key] ?? "100000";
});
afterEach(async () => {
  for (const key of keys) process.env[key] = saved[key];
  await Promise.all(opened.splice(0).map((app) => app.close()));
});
async function app(config: Record<string, string> = {}) {
  const fixture = await testApp({ config });
  opened.push(fixture.app);
  return { ...fixture, http: () => request(fixture.app.getHttpServer()) };
}

describe("rate limit settings", () => {
  it("falls back to the documented defaults for unset or invalid values", () => {
    expect(RATE_LIMIT_DEFAULTS).toEqual({ global: 240, login: 5, turns: 30 });
    expect(rateLimit("login", {})).toBe(5);
    expect(rateLimit("login", { RATE_LIMIT_LOGIN_PER_MINUTE: " " })).toBe(5);
    expect(rateLimit("turns", { RATE_LIMIT_TURNS_PER_MINUTE: "0" })).toBe(30);
    expect(rateLimit("global", { RATE_LIMIT_GLOBAL_PER_MINUTE: "abc" })).toBe(240);
    expect(rateLimit("global", { RATE_LIMIT_GLOBAL_PER_MINUTE: "7" })).toBe(7);
  });
});

describe("demo login throttling", () => {
  it("allows 5 attempts per minute per client, then answers 429 in the error envelope", async () => {
    process.env.RATE_LIMIT_LOGIN_PER_MINUTE = "5";
    const { http } = await app();
    for (let attempt = 0; attempt < 5; attempt++) await http().post("/auth/demo").expect(200);
    const blocked = await http().post("/auth/demo").expect(429);
    expect(blocked.body).toEqual({ code: "RATE_LIMITED" });
    expect(Number(blocked.headers["retry-after"])).toBeGreaterThan(0);
  });

  it("counts wrong passwords too and keeps clients apart", async () => {
    process.env.RATE_LIMIT_LOGIN_PER_MINUTE = "2";
    const { http } = await app({ DEMO_AUTH_MODE: "password", DEMO_PASSWORD_HASH: "x" });
    const login = (client: string) =>
      http()
        .post("/auth/demo")
        .set("X-Forwarded-For", client)
        .send({ email: "a@b.c", password: "p" });
    await login("203.0.113.10").expect(401);
    await login("203.0.113.10").expect(401);
    await login("203.0.113.10").expect(429);
    await login("203.0.113.11").expect(401);
  });
});

describe("turn throttling", () => {
  it("limits conversation turn creation without touching other routes", async () => {
    process.env.RATE_LIMIT_TURNS_PER_MINUTE = "2";
    const { http } = await app();
    const token = (await http().post("/auth/demo").expect(200)).body.accessToken as string;
    const id = "11111111-1111-4111-8111-111111111111";
    const send = () =>
      http()
        .post(`/conversations/sessions/${id}/messages`)
        .auth(token, { type: "bearer" })
        .send({ requestId: "22222222-2222-4222-8222-222222222222", message: "hello" });
    expect((await send()).status).not.toBe(429);
    expect((await send()).status).not.toBe(429);
    const blocked = await send();
    expect(blocked.status).toBe(429);
    expect(blocked.body).toEqual({ code: "RATE_LIMITED" });
    await http().get("/auth/me").auth(token, { type: "bearer" }).expect(200);
  });
});

describe("global throttling", () => {
  it("limits every other route per client but never the health probes", async () => {
    process.env.RATE_LIMIT_GLOBAL_PER_MINUTE = "3";
    const { http } = await app();
    for (let i = 0; i < 3; i++) await http().get("/auth/demo/mode").expect(200);
    expect((await http().get("/auth/demo/mode").expect(429)).body).toEqual({
      code: "RATE_LIMITED",
    });
    for (let i = 0; i < 6; i++) {
      await http().get("/health").expect(200);
      await http().get("/health/ready").expect(200);
    }
    await http().get("/auth/demo/mode").set("X-Forwarded-For", "203.0.113.50").expect(200);
  });
});

@Controller("whoami")
class WhoAmIController {
  @Get() ip(@Req() request: { ip: string }) {
    return { ip: request.ip };
  }
}

describe("trust proxy", () => {
  async function ipApp() {
    const moduleRef = await Test.createTestingModule({
      imports: [ConfigModule.forRoot({ ignoreEnvFile: true, isGlobal: true })],
      controllers: [WhoAmIController],
    }).compile();
    const nest = moduleRef.createNestApplication();
    configureApp(nest);
    await nest.init();
    opened.push(nest);
    return (forwarded?: string) => {
      const call = request(nest.getHttpServer()).get("/whoami");
      return (forwarded ? call.set("X-Forwarded-For", forwarded) : call).expect(200);
    };
  }

  it("uses the forwarded client when the proxy is on the private network", async () => {
    // The test client connects over loopback, i.e. it is a trusted proxy.
    const whoami = await ipApp();
    expect((await whoami("203.0.113.7")).body.ip).toBe("203.0.113.7");
    expect((await whoami("203.0.113.7, 10.1.2.3")).body.ip).toBe("203.0.113.7");
    expect((await whoami("203.0.113.7, 192.168.0.9, 172.16.4.4")).body.ip).toBe("203.0.113.7");
    expect((await whoami()).body.ip).toMatch(/127\.0\.0\.1$/);
  });

  it("does not trust a client address vouched for by a public proxy", async () => {
    const whoami = await ipApp();
    // 198.51.100.9 is public, so it is the client; whatever it claims about earlier hops is ignored.
    expect((await whoami("1.2.3.4, 198.51.100.9")).body.ip).toBe("198.51.100.9");
    expect((await whoami("1.2.3.4, 198.51.100.9, 10.0.0.2")).body.ip).toBe("198.51.100.9");
  });

  it("makes a spoofed leading X-Forwarded-For entry useless against the throttler", async () => {
    process.env.RATE_LIMIT_LOGIN_PER_MINUTE = "2";
    const { http } = await app();
    const login = (spoof: string) =>
      http().post("/auth/demo").set("X-Forwarded-For", `${spoof}, 203.0.113.99`);
    await login("1.1.1.1").expect(200);
    await login("2.2.2.2").expect(200);
    await login("3.3.3.3").expect(429);
  });
});

describe("client buckets", () => {
  it("keeps a client that sends garbage X-Forwarded-For entries from exhausting anyone else's bucket", async () => {
    process.env.RATE_LIMIT_GLOBAL_PER_MINUTE = "3";
    const { http } = await app();
    const token = (
      await http().post("/auth/demo").set("X-Forwarded-For", "203.0.113.1").expect(200)
    ).body.accessToken as string;
    const me = (forwarded: string) =>
      http().get("/auth/me").auth(token, { type: "bearer" }).set("X-Forwarded-For", forwarded);
    // The attacker pads the header with junk; the proxy's own entry still identifies them.
    for (let i = 0; i < 3; i++) await me("x, 203.0.113.99").expect(200);
    await me("x, 203.0.113.99").expect(429);
    await me("y, 203.0.113.99").expect(429);
    // Another visitor, and the web container's own address, keep their buckets.
    await me("203.0.113.50").expect(200);
    await me("junk, 203.0.113.51").expect(200);
    await http().get("/auth/me").auth(token, { type: "bearer" }).expect(200);
  });
});

describe("GET /health/ready", () => {
  async function health(db: object) {
    const moduleRef = await Test.createTestingModule({ imports: [AppModule] })
      .overrideProvider(PrismaService)
      .useValue(db)
      .compile();
    const nest = moduleRef.createNestApplication();
    configureApp(nest);
    await nest.init();
    opened.push(nest);
    return request(nest.getHttpServer());
  }

  it("answers 200 when the database answers SELECT 1", async () => {
    const queries: string[] = [];
    const api = await health({
      $queryRaw: async (parts: TemplateStringsArray) => {
        queries.push(parts.join("?"));
        return [{ "?column?": 1 }];
      },
    });
    expect((await api.get("/health/ready").expect(200)).body).toEqual({
      status: "ready",
      service: "talkytown-api",
      database: "up",
    });
    expect(queries).toEqual(["SELECT 1"]);
    await api.get("/health").expect(200).expect({ status: "ok", service: "talkytown-api" });
  });

  it("answers 503 without leaking the failure when the database is down", async () => {
    const api = await health({
      $queryRaw: async () => {
        throw new Error("connect ECONNREFUSED postgres://user:secret@db:5432");
      },
    });
    const response = await api.get("/health/ready").expect(503);
    expect(response.body).toEqual({ code: "DATABASE_UNAVAILABLE" });
    expect(JSON.stringify(response.body)).not.toContain("secret");
    await api.get("/health").expect(200);
  });
});

describe("Swagger UI switch", () => {
  it.each([
    [{}, true],
    [{ NODE_ENV: "development" }, true],
    [{ NODE_ENV: "production" }, false],
    [{ NODE_ENV: "production", API_DOCS_ENABLED: "true" }, true],
    [{ NODE_ENV: "development", API_DOCS_ENABLED: "false" }, false],
    [{ API_DOCS_ENABLED: "false" }, false],
  ])("%j serves the docs: %s", async (config, enabled) => {
    const { http } = await app(config);
    for (const path of ["/docs", "/docs-json"])
      await http()
        .get(path)
        .expect(enabled ? 200 : 404);
  });
});
