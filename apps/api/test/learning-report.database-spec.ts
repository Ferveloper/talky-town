import "reflect-metadata";
import { randomUUID } from "node:crypto";
import type { INestApplication } from "@nestjs/common";
import { JwtService } from "@nestjs/jwt";
import { Test } from "@nestjs/testing";
import request from "supertest";
import { afterAll, beforeAll, describe, expect, it, vi } from "vitest";
import type { LearningReportResponse } from "@talkytown/shared";
import { AppModule } from "../src/app.module";
import { PrismaService } from "../src/prisma/prisma.service";
import { ApplicationClock } from "../src/common/application-clock";
import { configureApp } from "../src/configure-app";
import { seedDemo } from "../prisma/seed-demo";

describe("Phase 11 PostgreSQL learning report", () => {
  let app: INestApplication;
  let db: PrismaService;
  let token: string;
  let childId: string;
  const users: string[] = [];
  const api = () => app.getHttpServer();
  const get = async <T>(path: string) =>
    (
      await request(api())
        .get(`/child-profiles/${childId}/${path}`)
        .auth(token, { type: "bearer" })
        .expect(200)
    ).body as T;
  const at = (iso: string) => new Date(iso);

  beforeAll(async () => {
    const module = await Test.createTestingModule({ imports: [AppModule] }).compile();
    app = module.createNestApplication();
    configureApp(app);
    await app.init();
    db = app.get(PrismaService);
    vi.spyOn(app.get(ApplicationClock), "now").mockImplementation(() => at("2026-04-10T10:00:00Z"));
    await seedDemo(db);
    const user = await db.user.create({
      data: { email: `phase11-${randomUUID()}@talkytown.local`, displayAlias: "Test Tutor" },
    });
    users.push(user.id);
    token = app.get(JwtService).sign({ sub: user.id, role: "adult" });
    childId = (
      await request(api())
        .post("/child-profiles")
        .auth(token, { type: "bearer" })
        .send({
          alias: "Report Pilot",
          age: 9,
          nativeLanguage: "es",
          targetLanguage: "en",
          learningLevel: "explorer",
          avatarCode: "luna",
        })
        .expect(201)
    ).body.id as string;
    const mission = await db.mission.findUniqueOrThrow({ where: { code: "animal-adventure" } });
    const session = (
      id: string,
      mode: string,
      status: string,
      missionProgress: number,
      startedAt: string,
      endedAt: string | null,
    ) => ({
      id: `${childId}-${id}`,
      childProfileId: childId,
      mode,
      status,
      missionProgress,
      missionId: mode === "guided-mission" ? mission.id : null,
      startedAt: at(startedAt),
      endedAt: endedAt ? at(endedAt) : null,
    });
    // March 2026 daylight-saving week: Monday 23 00:00 (UTC+1) to Monday 30 00:00 (UTC+2).
    await db.conversationSession.createMany({
      data: [
        session(
          "before",
          "free-talk",
          "completed",
          0,
          "2026-03-22T22:30:00Z",
          "2026-03-22T23:30:00Z",
        ),
        session(
          "mission",
          "guided-mission",
          "completed",
          100,
          "2026-03-29T21:30:00Z",
          "2026-03-29T21:50:00Z",
        ),
        session(
          "after",
          "guided-mission",
          "abandoned",
          67,
          "2026-03-29T22:00:00Z",
          "2026-03-29T22:10:00Z",
        ),
      ],
    });
    const xp = (id: string, amount: number, reason: string, createdAt: string) => ({
      id: `${childId}-xp-${id}`,
      childProfileId: childId,
      amount,
      reason,
      createdAt: at(createdAt),
    });
    await db.xpEvent.createMany({
      data: [
        xp("too-early", 5, "practice-turn", "2026-03-22T22:59:59Z"),
        xp("monday", 5, "practice-turn", "2026-03-22T23:00:00Z"),
        xp("sunday", 5, "practice-turn", "2026-03-29T21:59:59Z"),
        xp("reward", 30, "mission-completed", "2026-03-29T21:50:00Z"),
        xp("blocked", 0, "practice-turn", "2026-03-25T10:00:00Z"),
        xp("too-late", 5, "practice-turn", "2026-03-29T22:00:00Z"),
      ],
    });
    await db.vocabularyItem.createMany({
      data: [
        ["dog", "2026-03-25T10:00:00Z"],
        ["cat", "2026-03-22T23:00:00Z"],
        ["lion", "2026-03-29T22:00:00Z"],
        ...Array.from({ length: 22 }, (_, index) => [
          `word${String(index).padStart(2, "0")}`,
          "2026-10-25T22:30:00Z",
        ]),
      ].map(([term, firstSeenAt]) => ({
        childProfileId: childId,
        language: "en",
        term: term!,
        normalizedTerm: term!,
        firstSeenAt: at(firstSeenAt!),
        lastPracticedAt: at(firstSeenAt!),
      })),
    });
    const turn = (
      content: string,
      corrected: string | null,
      createdAt: string,
      role = "child",
      explanation: string | null = null,
    ) => ({
      sessionId: `${childId}-mission`,
      role,
      content,
      correctionNeeded: corrected !== null,
      correctedContent: corrected,
      correctionExplanation: explanation,
      createdAt: at(createdAt),
    });
    await db.conversationTurn.createMany({
      data: [
        turn("I likes cats", "I like cats", "2026-03-20T10:00:00Z", "child", "Old tip."),
        turn("I likes dogs", "I like dogs", "2026-04-01T10:00:00Z", "child", "Say I like."),
        turn("I has a dog", "I have a dog", "2026-04-02T10:00:00Z"),
        turn("I has a cat", "I have a cat", "2026-04-03T10:00:00Z", "child", "Say I have."),
        turn("a apple", "an apple", "2026-04-04T10:00:00Z"),
        turn("I want go", "I want to go", "2026-04-05T10:00:00Z"),
        turn("I likes it", "I likes it", "2026-04-06T10:00:00Z"),
        turn("I likes stars", "I like stars", "2026-04-06T10:00:00Z", "avatar"),
        turn("I likes fish", "I like fish", "2026-03-01T10:00:00Z"),
      ],
    });
    const badges = await db.badge.findMany({
      where: {
        code: { in: ["first-talk", "brave-speaker", "kind-corrector", "mission-complete"] },
      },
      orderBy: { code: "asc" },
    });
    await db.childBadge.createMany({
      data: badges.map((badge, index) => ({
        childProfileId: childId,
        badgeId: badge.id,
        awardedAt: at(`2026-03-2${index + 3}T10:00:00Z`),
      })),
    });
  });
  afterAll(async () => {
    if (db) await db.user.deleteMany({ where: { id: { in: users } } });
    await app?.close();
  });

  it("aggregates a daylight-saving week with half-open Madrid boundaries", async () => {
    const report = await get<LearningReportResponse>("learning-report?weekStart=2026-03-23");
    expect(report.week).toEqual({
      weekStart: "2026-03-23",
      from: "2026-03-22T23:00:00.000Z",
      to: "2026-03-29T22:00:00.000Z",
      timezone: "Europe/Madrid",
      previousWeekStart: "2026-03-16",
      nextWeekStart: "2026-03-30",
      practiceDays: [true, false, false, false, false, false, true],
      sessions: 1,
      completedSessions: 2,
      xp: 40,
      missionsCompleted: 1,
      newWords: ["cat", "dog"],
      newWordCount: 2,
    });
    expect(report.latestBadges.map((badge) => badge.code)).toEqual([
      "mission-complete",
      "kind-corrector",
      "first-talk",
    ]);
  });

  it("reports the top three genuine correction patterns from the last 30 days", async () => {
    // Ties on count are broken by recency; non-genuine, avatar and old corrections are ignored.
    const report = await get<LearningReportResponse>("learning-report");
    expect(report.week.weekStart).toBe("2026-04-06");
    expect(report.frequentErrors).toEqual([
      {
        from: "has",
        to: "have",
        count: 2,
        explanation: "Say I have.",
        lastSeenAt: "2026-04-03T10:00:00.000Z",
      },
      {
        from: "likes",
        to: "like",
        count: 2,
        explanation: "Say I like.",
        lastSeenAt: "2026-04-01T10:00:00.000Z",
      },
      { from: "want go", to: "want to go", count: 1, lastSeenAt: "2026-04-05T10:00:00.000Z" },
    ]);
  });

  it("limits new words to twenty in the 169-hour October week", async () => {
    vi.spyOn(app.get(ApplicationClock), "now").mockImplementationOnce(() =>
      at("2026-11-01T10:00:00Z"),
    );
    const report = await get<LearningReportResponse>("learning-report?weekStart=2026-10-19");
    expect(report.week).toMatchObject({
      from: "2026-10-18T22:00:00.000Z",
      to: "2026-10-25T23:00:00.000Z",
      newWordCount: 22,
    });
    expect(report.week.newWords).toEqual(
      Array.from({ length: 20 }, (_, index) => `word${String(index).padStart(2, "0")}`),
    );
  });
});
