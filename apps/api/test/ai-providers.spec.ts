import request from "supertest";
import { afterAll, beforeAll, describe, expect, it, vi } from "vitest";
import { AiProvidersService } from "../src/ai-providers/ai-providers.service";
import { MockAiProvider } from "@talkytown/ai-core";
import { testApp } from "./helpers/test-app";
describe("database-authoritative provider API", () => {
  let fixture: Awaited<ReturnType<typeof testApp>>;
  let token: string;
  beforeAll(async () => {
    fixture = await testApp();
    token = (await request(fixture.app.getHttpServer()).post("/auth/demo")).body.accessToken;
  });
  afterAll(async () => {
    await fixture?.app.close();
  });
  it("lists capabilities and activates configured Mock", async () => {
    const catalog = await request(fixture.app.getHttpServer())
      .get("/ai-providers")
      .auth(token, { type: "bearer" })
      .expect(200);
    expect(catalog.body.activeProvider).toBe("mock");
    expect(
      catalog.body.items.filter((item: { executable: boolean }) => item.executable),
    ).toHaveLength(3);
    await request(fixture.app.getHttpServer())
      .put("/ai-providers/active")
      .auth(token, { type: "bearer" })
      .send({ providerType: "mock" })
      .expect(200);
  });
  it.each(["openai-compatible-cloud", "local-openai-compatible"])(
    "rejects activation of %s without mutation",
    async (providerType) => {
      const before = structuredClone(fixture.rows("aiProviderConfig"));
      await request(fixture.app.getHttpServer())
        .put("/ai-providers/active")
        .auth(token, { type: "bearer" })
        .send({ providerType })
        .expect(422)
        .expect({ code: "PROVIDER_NOT_CONFIGURED" });
      expect(fixture.rows("aiProviderConfig")).toEqual(before);
    },
  );
  it("reports invalid selection without allowing environment to override it", async () => {
    const selected = fixture.rows("aiProviderConfig").find((row) => row.userId === "demo-adult")!;
    selected.providerType = "local-openai-compatible";
    process.env.AI_PROVIDER = "mock";
    try {
      await request(fixture.app.getHttpServer())
        .get("/ai-providers")
        .auth(token, { type: "bearer" })
        .expect(200);
      await expect(
        fixture.app.get(AiProvidersService).selected("demo-adult"),
      ).rejects.toMatchObject({ response: { code: "PROVIDER_NOT_CONFIGURED" } });
    } finally {
      delete process.env.AI_PROVIDER;
      selected.providerType = "mock";
    }
  });
  it("rejects missing, multiple, and invalid technical configuration", async () => {
    const selected = fixture.rows("aiProviderConfig").find((row) => row.userId === "demo-adult")!;
    selected.isActive = false;
    await request(fixture.app.getHttpServer())
      .get("/ai-providers")
      .auth(token, { type: "bearer" })
      .expect(200);
    await expect(fixture.app.get(AiProvidersService).selected("demo-adult")).rejects.toMatchObject({
      response: { code: "PROVIDER_CONFIGURATION_INVALID" },
    });
    selected.isActive = true;
    selected.model = "pretend-cloud-model";
    await request(fixture.app.getHttpServer())
      .get("/ai-providers")
      .auth(token, { type: "bearer" })
      .expect(200);
    await expect(fixture.app.get(AiProvidersService).selected("demo-adult")).rejects.toMatchObject({
      response: { code: "PROVIDER_CONFIGURATION_INVALID" },
    });
    selected.model = "talkytown-mock";
    fixture
      .rows("aiProviderConfig")
      .push({ ...selected, id: "second-config", providerType: "openai-compatible-cloud" });
    await request(fixture.app.getHttpServer())
      .get("/ai-providers")
      .auth(token, { type: "bearer" })
      .expect(200);
    await expect(fixture.app.get(AiProvidersService).selected("demo-adult")).rejects.toMatchObject({
      response: { code: "PROVIDER_CONFIGURATION_INVALID" },
    });
    fixture.rows("aiProviderConfig").pop();
  });
  it("handles Mock generation failure without selecting another adapter", async () => {
    const mock = fixture.app.get(MockAiProvider);
    vi.spyOn(mock, "generateConversationReply").mockRejectedValueOnce(
      new Error("private provider error"),
    );
    const service = fixture.app.get(AiProvidersService);
    const result = await service.generate("demo-adult", await service.selected("demo-adult"), {
      ageBand: "8-10",
      learningLevel: "starter",
      mode: "free-talk",
      message: "dog",
    });
    expect(result.reply).toContain("keep practicing");
    expect(JSON.stringify(result)).not.toContain("private");
    vi.restoreAllMocks();
  });
  it("fails a session pinned to a provider that is missing or incomplete, never using Mock instead", async () => {
    const service = fixture.app.get(AiProvidersService);
    const pinned = (aiProviderType: string | null, aiModel: string | null) =>
      service.forSession("demo-adult", { aiProviderType, aiModel });
    await expect(pinned(null, "m")).rejects.toMatchObject({
      response: { code: "PROVIDER_CONFIGURATION_INVALID" },
    });
    await expect(pinned("mock", null)).rejects.toMatchObject({
      response: { code: "PROVIDER_CONFIGURATION_INVALID" },
    });
    await expect(pinned("local-openai-compatible", "m")).rejects.toMatchObject({
      response: { code: "PROVIDER_NOT_CONFIGURED" },
    });
    await expect(pinned("mock", "another-model")).rejects.toMatchObject({
      response: { code: "PROVIDER_CONFIGURATION_INVALID" },
    });
  });
  it("rejects a connection test whose configuration changed while it ran", async () => {
    const service = fixture.app.get(AiProvidersService);
    const rows = fixture.rows("aiProviderConfig");
    const index = rows.findIndex((row) => row.userId === "demo-adult");
    const original = rows[index]!;
    const mock = fixture.app.get(MockAiProvider);
    const reply = await mock.generateConversationReply({
      ageBand: "8-10",
      learningLevel: "starter",
      mode: "free-talk",
      message: "dog",
    });
    await expect(service.test("demo-adult", "mock")).resolves.toMatchObject({ available: true });
    vi.spyOn(mock, "generateConversationReply").mockImplementationOnce(async () => {
      // Another request saves a new row while the provider is answering.
      rows[index] = { ...original, model: "changed-meanwhile" };
      return reply;
    });
    try {
      await expect(service.test("demo-adult", "mock")).rejects.toMatchObject({
        response: { code: "PROVIDER_CONFIGURATION_CHANGED" },
      });
    } finally {
      rows[index] = original;
      vi.restoreAllMocks();
    }
    await expect(service.test("demo-adult", "openai-compatible-cloud")).rejects.toMatchObject({
      response: { code: "PROVIDER_NOT_CONFIGURED" },
    });
  });
  it("refuses to configure Mock and to configure a destination outside the policy", async () => {
    const service = fixture.app.get(AiProvidersService);
    const input = { baseUrl: "https://untrusted.test/v1", model: "m" };
    await expect(service.configure("demo-adult", "mock", input)).rejects.toMatchObject({
      response: { code: "PROVIDER_CONFIGURATION_INVALID" },
    });
    await expect(
      service.configure("demo-adult", "openai-compatible-cloud", input),
    ).rejects.toMatchObject({ response: { code: "PROVIDER_URL_NOT_ALLOWED" } });
  });
});
