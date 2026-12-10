import { randomUUID } from "node:crypto";
import { JwtService } from "@nestjs/jwt";
import request from "supertest";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import type { SessionListResponse } from "@talkytown/shared";
import { ApplicationClock } from "../src/common/application-clock";
import { testApp } from "./helpers/test-app";

describe("Phase 11 adult session history", () => {
  let fixture: Awaited<ReturnType<typeof testApp>>;
  let token: string;
  let childId: string;
  let now: Date;
  const api = () => fixture.app.getHttpServer();
  const auth = { type: "bearer" } as const;
  const start = (mode: "guided-mission" | "free-talk", missionCode?: string) =>
    request(api())
      .post("/conversations/sessions")
      .auth(token, auth)
      .send({ requestId: randomUUID(), childProfileId: childId, mode, missionCode })
      .expect(201)
      .then((response) => response.body.session.id as string);
  const send = (id: string, message: string) =>
    request(api())
      .post(`/conversations/sessions/${id}/messages`)
      .auth(token, auth)
      .send({ requestId: randomUUID(), message })
      .expect(200);
  const end = (id: string) =>
    request(api()).post(`/conversations/sessions/${id}/end`).auth(token, auth).expect(200);
  const sessions = async (query = "") =>
    (
      await request(api())
        .get(`/child-profiles/${childId}/sessions${query}`)
        .auth(token, auth)
        .expect(200)
    ).body as SessionListResponse;

  beforeEach(async () => {
    fixture = await testApp();
    now = new Date("2026-12-10T10:00:00Z"); // Thursday in Madrid
    vi.spyOn(fixture.app.get(ApplicationClock), "now").mockImplementation(() => now);
    token = (await request(api()).post("/auth/demo").expect(200)).body.accessToken;
    childId = (
      await request(api())
        .post("/child-profiles")
        .auth(token, auth)
        .send({
          alias: "Quiet Owl",
          age: 9,
          nativeLanguage: "es",
          targetLanguage: "en",
          learningLevel: "explorer",
          avatarCode: "luna",
        })
        .expect(201)
    ).body.id;
  });
  afterEach(async () => fixture?.app.close());
  it("pages the session history newest first without turn text", async () => {
    const ids: string[] = [];
    for (let index = 0; index < 3; index++) {
      now = new Date(Date.UTC(2026, 11, 8 + index, 10));
      const id = await (index === 1
        ? start("guided-mission", "animal-adventure")
        : start("free-talk"));
      await send(id, "I likes cats");
      ids.push(id);
    }
    await end(ids[0]!);
    const first = await sessions("?limit=2");
    expect(first.items.map((item) => item.id)).toEqual([ids[2], ids[1]]);
    expect(first.nextCursor).toBe(ids[1]);
    expect(first.items[1]).toEqual({
      id: ids[1],
      mode: "guided-mission",
      missionCode: "animal-adventure",
      status: "active",
      missionProgress: 33,
      xpEarned: 5,
      startedAt: "2026-12-09T10:00:00.000Z",
      endedAt: null,
    });
    const second = await sessions(`?limit=2&cursor=${first.nextCursor}`);
    expect(second).toMatchObject({ nextCursor: null });
    expect(second.items).toEqual([
      expect.objectContaining({
        id: ids[0],
        mode: "free-talk",
        missionCode: null,
        status: "completed",
      }),
    ]);
    expect((await sessions()).items).toHaveLength(3);
    expect(JSON.stringify(first)).not.toContain("likes");
    for (const query of ["?limit=0", "?limit=101", "?limit=abc"])
      await request(api())
        .get(`/child-profiles/${childId}/sessions${query}`)
        .auth(token, auth)
        .expect(400)
        .expect((response) => expect(response.body.code).toBe("VALIDATION_ERROR"));
  });

  it("rejects unknown cursors and cursors from another profile", async () => {
    const other = (
      await request(api())
        .post("/child-profiles")
        .auth(token, auth)
        .send({
          alias: "Brave Fox",
          age: 7,
          nativeLanguage: "es",
          targetLanguage: "en",
          learningLevel: "starter",
          avatarCode: "luna",
        })
        .expect(201)
    ).body.id as string;
    const foreign = await request(api())
      .post("/conversations/sessions")
      .auth(token, auth)
      .send({ requestId: randomUUID(), childProfileId: other, mode: "free-talk" })
      .expect(201);
    for (const cursor of ["missing", foreign.body.session.id])
      await request(api())
        .get(`/child-profiles/${childId}/sessions?cursor=${cursor}`)
        .auth(token, auth)
        .expect(400)
        .expect((response) => expect(response.body).toEqual({ code: "INVALID_CURSOR" }));
  });

  it("enforces profile ownership and authentication", async () => {
    const outsider = await fixture.app
      .get(JwtService)
      .signAsync({ sub: "other-adult", role: "adult" });
    await request(api())
      .get(`/child-profiles/${childId}/sessions`)
      .auth(outsider, auth)
      .expect(404)
      .expect((response) => expect(response.body).toEqual({ code: "PROFILE_NOT_FOUND" }));
    await request(api()).get(`/child-profiles/${childId}/sessions`).expect(401);
  });
});
