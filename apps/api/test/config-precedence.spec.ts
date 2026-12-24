import { mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { Test } from "@nestjs/testing";
import request from "supertest";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { hashPassword } from "../src/auth/password-hash";
import { memoryPrisma } from "./helpers/memory-prisma";

/**
 * Starts the real AppModule with its real ConfigModule: no ConfigService override. A change of
 * precedence in @nestjs/config must never leave a password-protected demo open.
 */
const root = process.cwd();
let folder: string;

async function realApp(envFile: string[]) {
  writeFileSync(join(folder, ".env"), `${envFile.join("\n")}\n`);
  process.chdir(folder);
  // ConfigModule.forRoot() reads the environment when app.module is evaluated.
  vi.resetModules();
  const { AppModule } = await import("../src/app.module");
  const { PrismaService } = await import("../src/prisma/prisma.service");
  const { configureApp } = await import("../src/configure-app");
  const module = await Test.createTestingModule({ imports: [AppModule] })
    .overrideProvider(PrismaService)
    .useValue(memoryPrisma().db)
    .compile();
  const app = module.createNestApplication();
  configureApp(app);
  await app.init();
  return app;
}

beforeEach(() => {
  folder = mkdtempSync(join(tmpdir(), "talkytown-config-"));
  vi.stubEnv("JWT_SECRET", "test-secret-with-at-least-32-characters");
});
afterEach(() => {
  process.chdir(root);
  vi.unstubAllEnvs();
  vi.resetModules();
  rmSync(folder, { recursive: true, force: true });
});

// Each case loads the whole application again.
describe("configuration precedence of the running API", { timeout: 30_000 }, () => {
  it("keeps password mode from the environment when an env file says open", async () => {
    vi.stubEnv("NODE_ENV", "production");
    vi.stubEnv("DEMO_AUTH_MODE", "password");
    vi.stubEnv("DEMO_PASSWORD_HASH", await hashPassword("Sunny-Meadow-42"));
    const app = await realApp(["DEMO_AUTH_MODE=open", "DEMO_AUTH_ALLOW_OPEN_IN_PRODUCTION=true"]);
    try {
      const api = request(app.getHttpServer());
      expect((await api.get("/auth/demo/mode").expect(200)).body).toEqual({ mode: "password" });
      await api.post("/auth/demo").expect(401);
      await api.get("/docs").expect(404);
      await api.get("/docs-json").expect(404);
    } finally {
      await app.close();
    }
  });

  it("serves the validated value, not the raw one, for a blank variable", async () => {
    vi.stubEnv("NODE_ENV", "test");
    vi.stubEnv("DEMO_AUTH_MODE", "");
    const app = await realApp([]);
    try {
      const api = request(app.getHttpServer());
      expect((await api.get("/auth/demo/mode").expect(200)).body).toEqual({ mode: "open" });
    } finally {
      await app.close();
    }
  });

  it("refuses to start in production without an explicit login mode", async () => {
    vi.stubEnv("NODE_ENV", "production");
    vi.stubEnv("DEMO_AUTH_MODE", undefined);
    await expect(realApp([])).rejects.toThrow(/Production requires DEMO_AUTH_MODE=password/);
  });
});
