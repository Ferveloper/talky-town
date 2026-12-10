import "reflect-metadata";
import { randomUUID } from "node:crypto";
import type { INestApplication } from "@nestjs/common";
import { JwtService } from "@nestjs/jwt";
import { Test } from "@nestjs/testing";
import request from "supertest";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import type { SessionSummaryResponse } from "@talkytown/shared";
import { AppModule } from "../src/app.module";
import { PrismaService } from "../src/prisma/prisma.service";
import { configureApp } from "../src/configure-app";
import { seedDemo } from "../prisma/seed-demo";

describe("Phase 10 PostgreSQL session summary", () => {
  let app: INestApplication;
  let db: PrismaService;
  let token: string;
  const users: string[] = [];
  const api = () => app.getHttpServer();
  const summary = async (id: string, bearer = token) =>
    (
      await request(api())
        .get(`/conversations/sessions/${id}/summary`)
        .auth(bearer, { type: "bearer" })
        .expect(200)
    ).body as SessionSummaryResponse;

  beforeAll(async () => {
    const module = await Test.createTestingModule({ imports: [AppModule] }).compile();
    app = module.createNestApplication();
    configureApp(app);
    await app.init();
    db = app.get(PrismaService);
    await seedDemo(db);
    const user = await db.user.create({
      data: { email: `phase10-${randomUUID()}@talkytown.local`, displayAlias: "Test Tutor" },
    });
    users.push(user.id);
    await db.aiProviderConfig.create({
      data: { userId: user.id, providerType: "mock", model: "talkytown-mock" },
    });
    token = app.get(JwtService).sign({ sub: user.id, role: "adult" });
  });
  afterAll(async () => {
    if (db) await db.user.deleteMany({ where: { id: { in: users } } });
    await app?.close();
  });

  it("rebuilds a completed runtime mission from persisted rows", async () => {
    const childId = (
      await request(api())
        .post("/child-profiles")
        .auth(token, { type: "bearer" })
        .send({
          alias: "Summary Pilot",
          age: 9,
          nativeLanguage: "es",
          targetLanguage: "en",
          learningLevel: "explorer",
          avatarCode: "luna",
        })
        .expect(201)
    ).body.id as string;
    const start = async () =>
      (
        await request(api())
          .post("/conversations/sessions")
          .auth(token, { type: "bearer" })
          .send({
            requestId: randomUUID(),
            childProfileId: childId,
            mode: "guided-mission",
            missionCode: "animal-adventure",
          })
          .expect(201)
      ).body.session.id as string;
    const send = (id: string, message: string) =>
      request(api())
        .post(`/conversations/sessions/${id}/messages`)
        .auth(token, { type: "bearer" })
        .send({ requestId: randomUUID(), message })
        .expect(200);
    const first = await start();
    await send(first, "My phone number is 612345678 and I like rabbits");
    await send(first, "dog");
    const second = await start();
    for (const message of ["cat", "I like cats", "a lion"]) await send(second, message);

    const result = await summary(second);
    expect(result).toMatchObject({
      session: { id: second, status: "completed", missionProgress: 100, xpEarned: 45 },
      practiceXp: 15,
      completionRewardXp: 30,
      practicedWords: ["cat", "lion"],
      mission: { code: "animal-adventure", icon: "🐾", completed: true },
    });
    expect(result.badgesEarned.map((badge) => badge.code).sort()).toEqual([
      "animal-explorer",
      "mission-complete",
    ]);
    const earlier = await summary(first);
    expect(earlier.badgesEarned.map((badge) => badge.code)).toEqual(["first-talk"]);
    expect(earlier.practicedWords).toEqual(["dog"]);
    expect(earlier.mission?.objectives.map((objective) => objective.met)).toEqual([
      true,
      false,
      false,
    ]);

    const stranger = await db.user.create({
      data: { email: `phase10-${randomUUID()}@talkytown.local`, displayAlias: "Other Tutor" },
    });
    users.push(stranger.id);
    const other = app.get(JwtService).sign({ sub: stranger.id, role: "adult" });
    await request(api())
      .get(`/conversations/sessions/${second}/summary`)
      .auth(other, { type: "bearer" })
      .expect(404);
  });

  it("assigns shared-provenance demo awards to the session window that earned them", async () => {
    const demo = await db.user.findUniqueOrThrow({
      where: { email: process.env.DEMO_USER_EMAIL ?? "demo@talkytown.local" },
    });
    const demoToken = app.get(JwtService).sign({ sub: demo.id, role: "adult" });
    const sofia = await db.childProfile.findUniqueOrThrow({
      where: { userId_alias: { userId: demo.id, alias: "Sofia" } },
    });
    const sessionId = (key: string) => `demo-${sofia.id}-${key}`;
    const demoAwards = await db.childBadge.findMany({
      where: { childProfileId: sofia.id, source: "demo" },
      include: { badge: true },
    });
    const expected = async (key: string) => {
      const session = await db.conversationSession.findUniqueOrThrow({
        where: { id: sessionId(key) },
      });
      return demoAwards
        .filter(
          (award) => award.awardedAt >= session.startedAt && award.awardedAt <= session.endedAt!,
        )
        .map((award) => award.badge.code)
        .sort();
    };

    const animals = await summary(sessionId("animals"), demoToken);
    expect(animals).toMatchObject({
      practiceXp: 15,
      completionRewardXp: 30,
      practicedWords: ["dog", "cat"],
      mission: { code: "animal-adventure", completed: true },
    });
    expect(animals.badgesEarned.map((badge) => badge.code).sort()).toEqual(
      await expected("animals"),
    );
    const greetings = await summary(sessionId("greetings"), demoToken);
    expect(greetings.mission).toBeNull();
    expect(greetings.badgesEarned.map((badge) => badge.code).sort()).toEqual(
      await expected("greetings"),
    );
    expect(greetings.badgesEarned.map((badge) => badge.code)).not.toContain("animal-explorer");
  });
});
