import request from "supertest";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { testApp } from "./helpers/test-app";

describe("GET /avatars", () => {
  let fixture: Awaited<ReturnType<typeof testApp>>;
  const api = () => fixture.app.getHttpServer();
  const token = async () =>
    (await request(api()).post("/auth/demo").expect(200)).body.accessToken as string;
  beforeEach(async () => {
    fixture = await testApp();
  });
  afterEach(async () => {
    await fixture.app.close();
  });

  it("requires authentication", async () => {
    await request(api()).get("/avatars").expect(401);
    await request(api()).get("/avatars").set("Authorization", "Bearer invalid").expect(401);
  });

  it("lists active avatars with only code, name and personality", async () => {
    const response = await request(api())
      .get("/avatars")
      .auth(await token(), { type: "bearer" })
      .expect(200);
    expect(response.body).toEqual({
      items: [{ code: "luna", name: "Luna", personality: "Patient" }],
    });
  });

  it("hides inactive avatars and orders by code", async () => {
    const base = fixture.rows("avatar")[0]!;
    fixture
      .rows("avatar")
      .push(
        { ...base, id: "zed-id", code: "zed", name: "Zed", isActive: true },
        { ...base, id: "ada-id", code: "ada", name: "Ada", isActive: true },
        { ...base, id: "old-id", code: "old", name: "Old", isActive: false },
      );
    const response = await request(api())
      .get("/avatars")
      .auth(await token(), { type: "bearer" })
      .expect(200);
    expect(response.body.items.map((item: { code: string }) => item.code)).toEqual([
      "ada",
      "luna",
      "zed",
    ]);
    expect(Object.keys(response.body.items[0]).sort()).toEqual(["code", "name", "personality"]);
  });
});
