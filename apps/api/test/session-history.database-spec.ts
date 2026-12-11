import "reflect-metadata";
import { randomUUID } from "node:crypto";
import type { INestApplication } from "@nestjs/common";
import { JwtService } from "@nestjs/jwt";
import { Test } from "@nestjs/testing";
import request from "supertest";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import type { SessionListResponse } from "@talkytown/shared";
import { AppModule } from "../src/app.module";
import { PrismaService } from "../src/prisma/prisma.service";
import { configureApp } from "../src/configure-app";
import { seedDemo } from "../prisma/seed-demo";

describe("Phase 11 PostgreSQL session history", () => {
  let app: INestApplication;
  let db: PrismaService;
  let token: string;
  let childId: string;
  const users: string[] = [];
  const api = () => app.getHttpServer();
  const list = async (query: string) =>
    (
      await request(api())
        .get(`/child-profiles/${childId}/sessions${query}`)
        .auth(token, { type: "bearer" })
        .expect(200)
    ).body as SessionListResponse;
  const user = async () => {
    const row = await db.user.create({
      data: { email: `phase11-${randomUUID()}@talkytown.local`, displayAlias: "Test Tutor" },
    });
    users.push(row.id);
    return app.get(JwtService).sign({ sub: row.id, role: "adult" });
  };

  beforeAll(async () => {
    const module = await Test.createTestingModule({ imports: [AppModule] }).compile();
    app = module.createNestApplication();
    configureApp(app);
    await app.init();
    db = app.get(PrismaService);
    await seedDemo(db);
    token = await user();
    childId = (
      await request(api())
        .post("/child-profiles")
        .auth(token, { type: "bearer" })
        .send({
          alias: "History Pilot",
          age: 9,
          nativeLanguage: "es",
          targetLanguage: "en",
          learningLevel: "explorer",
          avatarCode: "luna",
        })
        .expect(201)
    ).body.id as string;
    const mission = await db.mission.findUniqueOrThrow({ where: { code: "animal-adventure" } });
    await db.conversationSession.createMany({
      data: [
        ...["tie-a", "tie-b", "tie-c"].map((id) => ({
          id: `${childId}-${id}`,
          childProfileId: childId,
          mode: "free-talk",
          status: "abandoned",
          startedAt: new Date("2026-04-08T10:00:00Z"),
          endedAt: new Date("2026-04-08T10:05:00Z"),
        })),
        {
          id: `${childId}-mission`,
          childProfileId: childId,
          mode: "guided-mission",
          missionId: mission.id,
          status: "completed",
          missionProgress: 100,
          xpEarned: 45,
          startedAt: new Date("2026-04-09T10:00:00Z"),
          endedAt: new Date("2026-04-09T10:10:00Z"),
        },
        {
          id: `${childId}-old`,
          childProfileId: childId,
          mode: "free-talk",
          status: "active",
          startedAt: new Date("2026-03-01T10:00:00Z"),
        },
      ],
    });
    await db.conversationTurn.create({
      data: { sessionId: `${childId}-mission`, role: "child", content: "I like cats" },
    });
  });
  afterAll(async () => {
    if (db) await db.user.deleteMany({ where: { id: { in: users } } });
    await app?.close();
  });

  it("pages sessions by start time with a stable id tie-break and no turn text", async () => {
    const ids: string[] = [];
    let cursor: string | null = null;
    do {
      const page: SessionListResponse = await list(`?limit=2${cursor ? `&cursor=${cursor}` : ""}`);
      expect(page.items.length).toBeLessThanOrEqual(2);
      expect(JSON.stringify(page)).not.toContain("I like cats");
      ids.push(...page.items.map((item) => item.id));
      cursor = page.nextCursor;
    } while (cursor);
    expect(ids.map((id) => id.slice(childId.length + 1))).toEqual([
      "mission",
      "tie-c",
      "tie-b",
      "tie-a",
      "old",
    ]);
    expect((await list("")).items[0]).toEqual({
      id: `${childId}-mission`,
      mode: "guided-mission",
      missionCode: "animal-adventure",
      status: "completed",
      missionProgress: 100,
      xpEarned: 45,
      startedAt: "2026-04-09T10:00:00.000Z",
      endedAt: "2026-04-09T10:10:00.000Z",
    });
    expect(await list(`?limit=1&cursor=${childId}-tie-a`)).toEqual({
      items: [expect.objectContaining({ id: `${childId}-old`, missionCode: null, endedAt: null })],
      nextCursor: null,
    });
  });

  it("rejects foreign cursors and other adults", async () => {
    const foreign = await db.conversationSession.findFirstOrThrow({
      where: { childProfileId: { not: childId } },
    });
    await request(api())
      .get(`/child-profiles/${childId}/sessions?cursor=${foreign.id}`)
      .auth(token, { type: "bearer" })
      .expect(400)
      .expect((response) => expect(response.body).toEqual({ code: "INVALID_CURSOR" }));
    const outsider = await user();
    await request(api())
      .get(`/child-profiles/${childId}/sessions`)
      .auth(outsider, { type: "bearer" })
      .expect(404)
      .expect((response) => expect(response.body).toEqual({ code: "PROFILE_NOT_FOUND" }));
  });
});
