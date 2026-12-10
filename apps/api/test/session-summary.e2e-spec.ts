import { randomUUID } from "node:crypto";
import { JwtService } from "@nestjs/jwt";
import request from "supertest";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import type { SessionSummaryResponse } from "@talkytown/shared";
import { testApp } from "./helpers/test-app";

describe("Phase 10 session summary", () => {
  let fixture: Awaited<ReturnType<typeof testApp>>;
  let token: string;
  let childId: string;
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
  const summary = async (id: string) =>
    (
      await request(api())
        .get(`/conversations/sessions/${id}/summary`)
        .auth(token, auth)
        .expect(200)
    ).body as SessionSummaryResponse;

  beforeEach(async () => {
    fixture = await testApp();
    token = (await request(api()).post("/auth/demo").expect(200)).body.accessToken;
    childId = (
      await request(api())
        .post("/child-profiles")
        .auth(token, auth)
        .send({
          alias: "Little Comet",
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

  it("rebuilds a completed mission with an XP breakdown, words and session badges", async () => {
    const id = await start("guided-mission", "space-explorer");
    await send(id, "My phone number is 612345678 and I see the moon");
    await send(id, "Mars");
    await send(id, "The stars shine");
    await send(id, "Mars is red");
    await send(id, "Astronauts fly in a rocket");
    const result = await summary(id);
    expect(result.session).toMatchObject({ id, status: "completed", missionProgress: 100 });
    expect(result.practiceXp).toBe(20);
    expect(result.completionRewardXp).toBe(50);
    expect(result.session.xpEarned).toBe(70);
    // The blocked message never became a child turn, so its words do not count.
    expect(result.practicedWords).toEqual(["mars", "star", "red", "rocket", "astronaut", "fly"]);
    expect(result.badgesEarned.map((badge) => badge.code).sort()).toEqual([
      "first-talk",
      "mission-complete",
    ]);
    expect(result.badgesEarned[0]).toMatchObject({
      title: expect.any(String),
      icon: expect.any(String),
      awardedAt: expect.any(String),
    });
    expect(result.mission).toEqual({
      code: "space-explorer",
      title: "space-explorer",
      icon: "🚀",
      completed: true,
      tip: "«Star» es estrella, «moon» es luna y «rocket» es cohete.",
      objectives: [
        { key: "night-sky", label: "¿Qué brilla de noche?", hint: "The stars!", met: true },
        { key: "mars-colour", label: "¿De qué color es Marte?", hint: "Mars is red.", met: true },
        {
          key: "travel",
          label: "¿Cómo viajan los astronautas?",
          hint: "In a rocket!",
          met: true,
        },
      ],
    });
    expect(JSON.stringify(result)).not.toContain("Astronauts fly in a rocket");
    expect(JSON.stringify(result)).not.toContain("612345678");
  });

  it("lists only badges earned by the session's own operations", async () => {
    const first = await start("guided-mission", "animal-adventure");
    await send(first, "dog");
    const second = await start("guided-mission", "animal-adventure");
    await send(second, "cat");
    await send(second, "I like cats");
    await send(second, "dog");
    expect((await summary(first)).badgesEarned.map((badge) => badge.code)).toEqual(["first-talk"]);
    expect((await summary(second)).badgesEarned.map((badge) => badge.code).sort()).toEqual([
      "animal-explorer",
      "mission-complete",
    ]);
  });

  it("reports an abandoned mission as incomplete with the objectives met so far", async () => {
    const id = await start("guided-mission", "ice-cream-shop");
    await send(id, "Can I have an ice cream, please?");
    await send(id, "Thank you");
    await request(api()).post(`/conversations/sessions/${id}/end`).auth(token, auth).expect(200);
    const result = await summary(id);
    expect(result.session.status).toBe("abandoned");
    expect(result).toMatchObject({ practiceXp: 10, completionRewardXp: 0 });
    expect(result.practicedWords).toEqual(["ice cream", "please", "thank you"]);
    expect(result.mission).toMatchObject({ code: "ice-cream-shop", completed: false });
    expect(result.mission?.objectives.map((objective) => objective.met)).toEqual([
      true,
      false,
      false,
    ]);
  });

  it("returns a null mission for free talk and counts its completion reward", async () => {
    const id = await start("free-talk");
    await send(id, "Hello");
    await send(id, "I like dogs");
    await send(id, "A red bird");
    await request(api()).post(`/conversations/sessions/${id}/end`).auth(token, auth).expect(200);
    const result = await summary(id);
    expect(result.mission).toBeNull();
    expect(result).toMatchObject({ practiceXp: 15, completionRewardXp: 10 });
    expect(result.practicedWords).toEqual(["hello", "dog", "bird", "red"]);
  });

  it("summarizes an untouched active session with nothing earned", async () => {
    const id = await start("guided-mission", "animal-adventure");
    expect(await summary(id)).toMatchObject({
      session: { status: "active", missionProgress: 0 },
      practiceXp: 0,
      completionRewardXp: 0,
      practicedWords: [],
      badgesEarned: [],
      mission: { completed: false },
    });
  });

  it("hides another adult's session behind 404", async () => {
    const id = await start("guided-mission", "animal-adventure");
    token = await fixture.app.get(JwtService).signAsync({ sub: "other-adult", role: "adult" });
    const response = await request(api())
      .get(`/conversations/sessions/${id}/summary`)
      .auth(token, auth)
      .expect(404);
    expect(response.body).toEqual({ code: "SESSION_NOT_FOUND" });
    await request(api())
      .get(`/conversations/sessions/missing/summary`)
      .auth(token, auth)
      .expect(404);
    await request(api()).get(`/conversations/sessions/${id}/summary`).expect(401);
  });
});
