import "reflect-metadata";
import { createPrismaClient } from "../src/prisma/prisma-client";
import { Test } from "@nestjs/testing";
import request from "supertest";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { AppModule } from "../src/app.module";
import { configureApp } from "../src/configure-app";
import { assertResetConfirmed, resetDemo } from "../prisma/demo-reset";
import { seedDemo } from "../prisma/seed-demo";
import { verifyDemoData } from "../prisma/seed-verification";

const prisma = createPrismaClient();
// The fingerprint covers generated ids, which a reset renews; counts and provenance must match.
const shape = (summary: Awaited<ReturnType<typeof verifyDemoData>>) => ({
  counts: summary.counts,
  awardProvenance: summary.awardProvenance,
});
const outsiderEmail = "demo-reset-outsider@talkytown.local";

describe("demo:reset on PostgreSQL", () => {
  beforeAll(async () => {
    await seedDemo(prisma);
  });
  afterAll(async () => {
    await prisma.user.deleteMany({ where: { email: outsiderEmail } });
    await prisma.$disconnect();
  });

  it("refuses to run unless DEMO_RESET_CONFIRM=yes", () => {
    for (const value of [undefined, "", "y", "true", "YES", "no"])
      expect(() => assertResetConfirmed({ DEMO_RESET_CONFIRM: value })).toThrow(
        /DEMO_RESET_CONFIRM=yes/,
      );
    expect(() => assertResetConfirmed({ DEMO_RESET_CONFIRM: "yes" })).not.toThrow();
  });

  it("deletes everything the demo adult owns and restores the seed, leaving other adults alone", async () => {
    const pristine = shape(await verifyDemoData(prisma));
    const adult = await prisma.user.findUniqueOrThrow({
      where: { email: process.env.DEMO_USER_EMAIL ?? "demo@talkytown.local" },
    });
    const avatar = await prisma.avatar.findUniqueOrThrow({ where: { code: "luna" } });
    const badge = await prisma.badge.findFirstOrThrow();

    // A visitor's leftovers: profile, session, turns, XP, badge, vocabulary, safety event, provider.
    const visitor = await prisma.childProfile.create({
      data: { userId: adult.id, alias: "Visitor Pip", age: 8, ageBand: "6-8", avatarId: avatar.id },
    });
    const session = await prisma.conversationSession.create({
      data: { childProfileId: visitor.id, avatarId: avatar.id, mode: "free-talk" },
    });
    await prisma.conversationTurn.create({
      data: { sessionId: session.id, role: "child", content: "I like cats" },
    });
    await prisma.xpEvent.create({
      data: {
        childProfileId: visitor.id,
        sessionId: session.id,
        amount: 5,
        reason: "practice-turn",
      },
    });
    await prisma.childBadge.create({ data: { childProfileId: visitor.id, badgeId: badge.id } });
    await prisma.vocabularyItem.create({
      data: { childProfileId: visitor.id, language: "en", term: "cat", normalizedTerm: "cat" },
    });
    await prisma.safetyEvent.create({
      data: {
        childProfileId: visitor.id,
        sessionId: session.id,
        reason: "test",
        category: "personal-data",
        action: "blocked",
      },
    });
    await prisma.aiProviderConfig.create({
      data: { userId: adult.id, providerType: "local-openai-compatible", isActive: false },
    });
    // Another adult's data must survive.
    const outsider = await prisma.user.create({
      data: { email: outsiderEmail, displayAlias: "Outsider", role: "adult" },
    });
    await prisma.childProfile.create({
      data: { userId: outsider.id, alias: "Outsider Kid", age: 7, ageBand: "6-8" },
    });
    await prisma.aiProviderConfig.create({
      data: { userId: outsider.id, providerType: "mock", isActive: true },
    });

    const removed = await resetDemo(prisma);
    expect(removed.profiles).toBe(3);
    expect(removed.sessions).toBe(7);

    expect(shape(await verifyDemoData(prisma))).toEqual(pristine);
    expect(await prisma.childProfile.count({ where: { id: visitor.id } })).toBe(0);
    expect(await prisma.conversationSession.count({ where: { id: session.id } })).toBe(0);
    expect(await prisma.conversationTurn.count({ where: { sessionId: session.id } })).toBe(0);
    expect(await prisma.xpEvent.count({ where: { childProfileId: visitor.id } })).toBe(0);
    expect(await prisma.safetyEvent.count({ where: { sessionId: session.id } })).toBe(0);
    expect(
      await prisma.aiProviderConfig.findMany({
        where: { userId: adult.id },
        select: { providerType: true, isActive: true },
      }),
    ).toEqual([{ providerType: "mock", isActive: true }]);
    expect(await prisma.childProfile.count({ where: { userId: outsider.id } })).toBe(1);
    expect(await prisma.aiProviderConfig.count({ where: { userId: outsider.id } })).toBe(1);
  });

  it("is repeatable and works when the demo adult does not exist yet", async () => {
    await resetDemo(prisma);
    const first = shape(await verifyDemoData(prisma));
    await resetDemo(prisma);
    expect(shape(await verifyDemoData(prisma))).toEqual(first);
    await prisma.user.delete({
      where: { email: process.env.DEMO_USER_EMAIL ?? "demo@talkytown.local" },
    });
    expect(await resetDemo(prisma)).toEqual({ profiles: 0, sessions: 0 });
    expect(shape(await verifyDemoData(prisma))).toEqual(first);
  });

  it("GET /health/ready answers 200 against the real database", async () => {
    const moduleRef = await Test.createTestingModule({ imports: [AppModule] }).compile();
    const app = moduleRef.createNestApplication();
    configureApp(app);
    await app.init();
    try {
      await request(app.getHttpServer())
        .get("/health/ready")
        .expect(200)
        .expect({ status: "ready", service: "talkytown-api", database: "up" });
    } finally {
      await app.close();
    }
  });
});
