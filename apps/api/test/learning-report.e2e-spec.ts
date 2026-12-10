import { randomUUID } from "node:crypto";
import { JwtService } from "@nestjs/jwt";
import request from "supertest";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import type { LearningReportResponse } from "@talkytown/shared";
import { ApplicationClock } from "../src/common/application-clock";
import { testApp } from "./helpers/test-app";

describe("Phase 11 adult learning report", () => {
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
  const report = async (query = "") =>
    (
      await request(api())
        .get(`/child-profiles/${childId}/learning-report${query}`)
        .auth(token, auth)
        .expect(200)
    ).body as LearningReportResponse;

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

  it("summarizes the current week with practice days, XP, missions, words and error patterns", async () => {
    const free = await start("free-talk");
    await send(free, "I likes cats");
    await end(free);
    now = new Date("2026-12-11T09:00:00Z");
    const guided = await start("guided-mission", "animal-adventure");
    await send(guided, "cat");
    await send(guided, "I likes dogs");
    await send(guided, "dog");
    const result = await report();
    const xp = fixture.rows("xpEvent").reduce((sum, row) => sum + Number(row.amount), 0);
    expect(result.week).toEqual({
      weekStart: "2026-12-07",
      from: "2026-12-06T23:00:00.000Z",
      to: "2026-12-13T23:00:00.000Z",
      timezone: "Europe/Madrid",
      previousWeekStart: "2026-11-30",
      nextWeekStart: null,
      practiceDays: [false, false, false, true, true, false, false],
      sessions: 2,
      completedSessions: 2,
      xp,
      missionsCompleted: 1,
      newWords: ["cat", "dog"],
      newWordCount: 2,
    });
    expect(xp).toBeGreaterThan(0);
    expect(result.frequentErrors).toEqual([
      {
        from: "likes",
        to: "like",
        count: 2,
        explanation: expect.any(String),
        lastSeenAt: (
          fixture.rows("conversationTurn").find((row) => row.content === "I likes dogs")!
            .createdAt as Date
        ).toISOString(),
      },
    ]);
    const awards = [...fixture.rows("childBadge")]
      .sort(
        (a, b) =>
          (b.awardedAt as Date).getTime() - (a.awardedAt as Date).getTime() ||
          String(b.id).localeCompare(String(a.id)),
      )
      .slice(0, 3);
    expect(fixture.rows("childBadge").length).toBeGreaterThan(3);
    expect(result.latestBadges).toEqual(
      awards.map((award) => {
        const badge = fixture.rows("badge").find((row) => row.id === award.badgeId)!;
        return {
          code: badge.code,
          title: badge.title,
          awardedAt: (award.awardedAt as Date).toISOString(),
        };
      }),
    );
    const text = JSON.stringify(result);
    expect(text).not.toContain("I likes cats");
    expect(text).not.toContain("I like dogs");
  });

  it("navigates to an earlier week and keeps the 30-day error window independent", async () => {
    const free = await start("free-talk");
    await send(free, "I likes cats");
    const previous = await report("?weekStart=2026-11-30");
    expect(previous.week).toMatchObject({
      weekStart: "2026-11-30",
      previousWeekStart: "2026-11-23",
      nextWeekStart: "2026-12-07",
      practiceDays: [false, false, false, false, false, false, false],
      sessions: 0,
      completedSessions: 0,
      xp: 0,
      missionsCompleted: 0,
      newWords: [],
      newWordCount: 0,
    });
    expect(previous.frequentErrors).toHaveLength(1);
    now = new Date("2027-01-10T10:00:00Z");
    expect((await report()).frequentErrors).toEqual([]);
  });

  it("omits unsafe fragments and explanations at the response boundary", async () => {
    const id = await start("free-talk");
    await send(id, "hello");
    const turn = (content: string, corrected: string, explanation: string, minute: number) =>
      fixture.rows("conversationTurn").push({
        id: randomUUID(),
        sessionId: id,
        role: "child",
        content,
        correctionNeeded: true,
        correctedContent: corrected,
        correctionExplanation: explanation,
        inputMode: "text",
        xpAwarded: 5,
        createdAt: new Date(now.getTime() - minute * 60_000),
      });
    turn("I live at Calle Mayor", "My address is Calle Mayor", "Say it like this.", 3);
    turn("I has a dog", "I have a dog", "Tell me where you live", 2);
    turn("I likes it", "I likes it", "Not a genuine correction.", 1);
    const result = await report();
    expect(result.frequentErrors).toEqual([
      { from: "has", to: "have", count: 1, lastSeenAt: expect.any(String) },
    ]);
    const text = JSON.stringify(result);
    expect(text).not.toContain("Calle Mayor");
    expect(text).not.toContain("where you live");
  });

  it("validates weekStart and enforces profile ownership", async () => {
    for (const value of ["2026-12-08", "2026-12-14", "2026-02-30", "monday"]) {
      const response = await request(api())
        .get(`/child-profiles/${childId}/learning-report?weekStart=${value}`)
        .auth(token, auth)
        .expect(400);
      expect(response.body, value).toEqual({ code: "INVALID_WEEK_START" });
    }
    await request(api())
      .get(`/child-profiles/${childId}/learning-report?week=2026-12-07`)
      .auth(token, auth)
      .expect(400)
      .expect((response) => expect(response.body.code).toBe("VALIDATION_ERROR"));
    const outsider = await fixture.app
      .get(JwtService)
      .signAsync({ sub: "other-adult", role: "adult" });
    for (const path of ["learning-report", "learning-report?weekStart=bad"])
      await request(api())
        .get(`/child-profiles/${childId}/${path}`)
        .auth(outsider, auth)
        .expect(404)
        .expect((response) => expect(response.body).toEqual({ code: "PROFILE_NOT_FOUND" }));
    await request(api()).get(`/child-profiles/${childId}/learning-report`).expect(401);
  });
});
