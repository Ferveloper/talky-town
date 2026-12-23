import { JwtService } from "@nestjs/jwt";
import request from "supertest";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import {
  ConversationStoreService,
  type ConversationSnapshot,
} from "../src/conversations/conversation-store.service";
import { testApp } from "./helpers/test-app";

describe("who and what may continue", () => {
  let fixture: Awaited<ReturnType<typeof testApp>>;
  const http = () => request(fixture.app.getHttpServer());
  beforeAll(async () => {
    fixture = await testApp();
  });
  afterAll(async () => {
    await fixture?.app.close();
  });

  it("rejects a correctly signed token that is not a current adult", async () => {
    const jwt = fixture.app.get(JwtService);
    const sign = (claims: object, audience = "talkytown-demo") =>
      jwt.signAsync(claims, { issuer: "talkytown-api", audience, expiresIn: 60 });
    const me = (token: string) => http().get("/auth/me").auth(token, { type: "bearer" });
    await me(await sign({ sub: "demo-adult", role: "adult" })).expect(200);
    for (const token of [
      await sign({ sub: "demo-adult", role: "child" }),
      await sign({ role: "adult" }),
      await sign({ sub: "deleted-adult", role: "adult" }),
      await sign({ sub: "demo-adult", role: "adult" }, "another-app"),
    ])
      await me(token).expect(401).expect({ code: "UNAUTHORIZED" });
  });

  it("rejects provider routes for unknown providers and unexpected test bodies", async () => {
    const token = (await http().post("/auth/demo").expect(200)).body.accessToken as string;
    const test = (type: string) =>
      http().post(`/ai-providers/${type}/test`).auth(token, { type: "bearer" });
    await test("openai").expect(400).expect({ code: "VALIDATION_ERROR" });
    await test("mock").send({ model: "x" }).expect(400).expect({ code: "VALIDATION_ERROR" });
    await test("mock").expect(200);
  });

  it("stops a conversation whose avatar or mission stopped being valid", () => {
    const store = fixture.app.get(ConversationStoreService);
    const valid = {
      status: "active",
      mode: "guided-mission",
      avatarId: "luna",
      avatar: { isActive: true },
      childProfile: { avatarId: "luna", age: 8 },
      mission: { isActive: true, minAge: 5, maxAge: 12 },
    };
    const check = (change: object) =>
      store.assertActive({ ...valid, ...change } as unknown as ConversationSnapshot);
    const code = (value: string) => expect.objectContaining({ response: { code: value } });
    expect(() => check({})).not.toThrow();
    expect(() => check({ mode: "free-talk", mission: null })).not.toThrow();
    expect(() => check({ status: "completed" })).toThrow(code("SESSION_NOT_ACTIVE"));
    expect(() => check({ avatar: { isActive: false } })).toThrow(code("AVATAR_UNAVAILABLE"));
    expect(() => check({ avatarId: "leo" })).toThrow(code("AVATAR_UNAVAILABLE"));
    expect(() => check({ mission: { ...valid.mission, isActive: false } })).toThrow(
      code("MISSION_INELIGIBLE"),
    );
    expect(() => check({ mission: { ...valid.mission, minAge: 9 } })).toThrow(
      code("MISSION_INELIGIBLE"),
    );
    expect(() => check({ mission: { ...valid.mission, maxAge: 7 } })).toThrow(
      code("MISSION_INELIGIBLE"),
    );
  });
});
