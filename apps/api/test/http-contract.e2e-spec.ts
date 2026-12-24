import type { INestApplication } from "@nestjs/common";
import request from "supertest";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { testApp } from "./helpers/test-app";

/** Error bodies that depend on the HTTP platform (body parser and query parser of Express 5). */
let app: INestApplication;
let token: string;
let sessions: string;
const api = () => request(app.getHttpServer());

beforeAll(async () => {
  ({ app } = await testApp());
  token = (await api().post("/auth/demo").expect(200)).body.accessToken;
  const child = await api()
    .post("/child-profiles")
    .auth(token, { type: "bearer" })
    .send({
      alias: "Http Explorer",
      age: 8,
      nativeLanguage: "es",
      targetLanguage: "en",
      learningLevel: "explorer",
      avatarCode: "luna",
    })
    .expect(201);
  sessions = `/child-profiles/${child.body.id}/sessions`;
});
afterAll(async () => {
  await app.close();
});

describe("HTTP platform contract", () => {
  it.each([
    ["malformed JSON", "application/json", "{bad", 400],
    ["an unknown charset", "application/json; charset=foo", "{}", 415],
    ["an oversized body", "application/json", JSON.stringify({ alias: "x".repeat(200_000) }), 413],
  ])("rejects %s without echoing the input", async (_name, type, body, status) => {
    const response = await api()
      .post("/child-profiles")
      .auth(token, { type: "bearer" })
      .set("content-type", type)
      .send(body)
      .expect(status);
    expect(response.body).toEqual({ code: "REQUEST_REJECTED" });
  });

  it("accepts a missing login body and rejects an array", async () => {
    await api().post("/auth/demo").expect(200);
    const response = await api()
      .post("/auth/demo")
      .set("content-type", "application/json")
      .send("[]")
      .expect(400);
    expect(response.body.code).toBe("VALIDATION_ERROR");
  });

  it.each(["limit=2&limit=3", "limit[]=2", "limit[a]=2", "__proto__[limit]=1", "limit=0"])(
    "rejects the query string %s",
    async (query) => {
      const response = await api()
        .get(`${sessions}?${query}`)
        .auth(token, { type: "bearer" })
        .expect(400);
      expect(response.body.code).toBe("VALIDATION_ERROR");
    },
  );

  it("converts a plain numeric query parameter", async () => {
    await api().get(`${sessions}?limit=2`).auth(token, { type: "bearer" }).expect(200);
  });
});
