import { randomUUID } from "node:crypto";
import request from "supertest";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { MockAiProvider } from "@talkytown/ai-core";
import { missionCatalog } from "@talkytown/shared";
import { testApp } from "./helpers/test-app";

describe("Phase 10 guided missions over HTTP", () => {
  let fixture: Awaited<ReturnType<typeof testApp>>;
  let token: string;
  const api = () => fixture.app.getHttpServer();
  const auth = { type: "bearer" } as const;
  const profile = async (age: number, avatarCode = "luna") =>
    (
      await request(api())
        .post("/child-profiles")
        .auth(token, auth)
        .send({
          alias: `Explorer ${age}`,
          age,
          nativeLanguage: "es",
          targetLanguage: "en",
          learningLevel: "starter",
          avatarCode,
        })
        .expect(201)
    ).body.id as string;
  const start = (childProfileId: string, missionCode: string) =>
    request(api())
      .post("/conversations/sessions")
      .auth(token, auth)
      .send({ requestId: randomUUID(), childProfileId, mode: "guided-mission", missionCode })
      .expect(201);
  const send = (id: string, message: string) =>
    request(api())
      .post(`/conversations/sessions/${id}/messages`)
      .auth(token, auth)
      .send({ requestId: randomUUID(), message })
      .expect(200);

  beforeEach(async () => {
    fixture = await testApp();
    token = (await request(api()).post("/auth/demo").expect(200)).body.accessToken;
  });
  afterEach(async () => {
    vi.restoreAllMocks();
    await fixture?.app.close();
  });

  it("lists icon, difficulty and objective views without avatar prompts", async () => {
    const child = await profile(9);
    const response = await request(api())
      .get(`/child-profiles/${child}/missions`)
      .auth(token, auth)
      .expect(200);
    const codes = response.body.items.map((item: { code: string }) => item.code);
    expect(codes).toEqual(["animal-adventure", "ice-cream-shop", "space-explorer"]);
    const space = missionCatalog.find((mission) => mission.code === "space-explorer")!;
    expect(response.body.items[2]).toMatchObject({
      code: "space-explorer",
      icon: "🚀",
      difficulty: 3,
      estimatedXp: 50,
      objectives: space.objectives.map(({ key, label, hint }) => ({ key, label, hint })),
    });
    expect(JSON.stringify(response.body)).not.toContain("avatarPrompt");
  });

  it("lets a child introduce themselves and completes Meet a New Friend", async () => {
    const mock = vi.spyOn(fixture.app.get(MockAiProvider), "generateConversationReply");
    const child = await profile(6);
    const started = await start(child, "meet-a-new-friend");
    expect(started.body.openingTurn.content).toBe(
      "Hi! I'm Luna and I'm new in the park. Can you say hello to me?",
    );
    const id = started.body.session.id as string;

    const blocked = await send(id, "My surname is Person");
    expect(blocked.body.safety).toMatchObject({ flagged: true, reason: "identity-data" });
    expect(blocked.body.session.missionProgress).toBe(0);
    expect(mock).not.toHaveBeenCalled();

    const offTopic = await send(id, "I like dogs");
    expect(offTopic.body.session.missionProgress).toBe(0);
    expect(offTopic.body.avatarTurn.content).toBe("Let's try again! Can you say hello to me?");
    expect(mock.mock.calls[0]![0].missionContext).toEqual({
      code: "meet-a-new-friend",
      scenario: "Luna is new in the park and wants to make a new friend.",
    });

    const greeted = await send(id, "Hello!");
    expect(greeted.body.session.missionProgress).toBe(33);
    expect(greeted.body.avatarTurn.content).toBe(
      "Hello! I'm happy to see you. Your turn! Introduce yourself, starting with I'm.",
    );
    expect(mock.mock.calls[1]![0]).toMatchObject({
      missionObjective: "Can you say hello to me?",
      missionPrompt: "Your turn! Introduce yourself, starting with I'm.",
      missionContext: { reaction: "Hello! I'm happy to see you." },
    });

    const named = await send(id, "My name is Leo");
    expect(named.body.safety).toEqual({ flagged: false });
    expect(named.body.childTurn.content).toBe("My name is Leo");
    expect(named.body.session.missionProgress).toBe(67);

    const done = await send(id, "I like dogs");
    expect(done.body.session).toMatchObject({ missionProgress: 100, status: "completed" });
    expect(done.body.avatarTurn.content).toBe(
      "Cool! Now we are friends. Great work! You completed the mission.",
    );
    expect(mock.mock.calls[3]![0]).toMatchObject({
      missionPrompt: "Great work! You completed the mission.",
      missionContext: { reaction: "Cool! Now we are friends." },
    });
  });

  it("accepts Spanish first-name introductions as safe child input", async () => {
    const child = await profile(6);
    const id = (await start(child, "meet-a-new-friend")).body.session.id as string;
    const response = await send(id, "Me llamo Leo");
    expect(response.body.safety).toEqual({ flagged: false });
    expect(response.body.childTurn.content).toBe("Me llamo Leo");
  });
});
