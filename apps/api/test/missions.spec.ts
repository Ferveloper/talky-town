import { describe, expect, it } from "vitest";
import { missionCatalog, withAvatar } from "@talkytown/shared";
import {
  MissionEvaluationService,
  missionCompletedPrompt,
} from "../src/missions/mission-evaluation.service";
import { missionRules } from "../src/missions/mission-rules";
import { screenText } from "../src/safety/safety-rules";
import { SafetyService } from "../src/safety/safety.service";
import { MockAiProvider } from "@talkytown/ai-core";
describe("deterministic mission engine", () => {
  it.each([
    ["meet-a-new-friend", ["Hello", "I'm Sam", "I like dogs"]],
    ["meet-a-new-friend", ["Hi Luna!", "My name is Sam.", "I like games"]],
    ["meet-a-new-friend", ["Hey", "I am Sam", "My favourite sport is football"]],
    ["meet-a-new-friend", ["Hello", "I'm Sam", "I like animals"]],
    ["meet-a-new-friend", ["Hello", "I'm Sam", "I like games"]],
    ["meet-a-new-friend", ["Hello", "I'm Sam", "I like sports"]],
    ["meet-a-new-friend", ["Hi", "I am Sam", "I love music"]],
    ["animal-adventure", ["dog", "I likes dogs", "cat"]],
    ["ice-cream-shop", ["Can I have ice cream", "chocolate", "Thank you"]],
    ["ice-cream-shop", ["I would like an ice cream", "Vanilla, please", "Thanks!"]],
    ["ice-cream-shop", ["An ice cream cone, please", "Strawberry", "Thank you so much"]],
    ["space-explorer", ["The stars!", "Mars is red", "In a rocket"]],
    ["space-explorer", ["The moon", "It is red", "They fly"]],
  ])("completes %s through exactly three steps with %j", (code, answers) => {
    const engine = new MissionEvaluationService();
    let progress = 0;
    const history: string[] = [];
    for (const [index, message] of answers.entries()) {
      const result = engine.evaluate(code, progress, message, history);
      expect(result.progress).toBe([33, 67, 100][index]);
      expect(result.completed).toBe(index === 2);
      progress = result.progress;
      history.push(message);
    }
    expect(engine.prompt(code, progress)).toBe(missionCompletedPrompt);
  });
  it.each([
    ["meet-a-new-friend", 0, "I like dogs"],
    ["meet-a-new-friend", 33, "Hello again"],
    ["meet-a-new-friend", 33, "I'm"],
    ["meet-a-new-friend", 33, "I'm fine"],
    ["meet-a-new-friend", 33, "I am happy"],
    ["meet-a-new-friend", 33, "I'm tired"],
    ["meet-a-new-friend", 33, "I am from Spain"],
    ["meet-a-new-friend", 33, "I'm going home"],
    ["meet-a-new-friend", 67, "I like it"],
    ["meet-a-new-friend", 67, "My name is Sam"],
    ["ice-cream-shop", 0, "Ice cream"],
    ["ice-cream-shop", 0, "Can I have a cookie?"],
    ["ice-cream-shop", 33, "Thank you"],
    ["space-explorer", 0, "Mars"],
    ["space-explorer", 33, "Mars is blue"],
    ["space-explorer", 67, "They walk"],
  ])("does not advance %s at %i for off-topic %j", (code, progress, message) => {
    const result = new MissionEvaluationService().evaluate(code, progress, message, []);
    expect(result).toEqual({ progress, completed: false });
  });
  it.each([
    ["animal-adventure", 0, "A monkey", []],
    ["animal-adventure", 33, "I love giraffes", ["A monkey"]],
    ["animal-adventure", 67, "A zebra", ["lion", "I like lions"]],
    ["animal-adventure", 67, "Two mice and a sheep", ["owl", "I like owls"]],
    ["space-explorer", 67, "In a spaceship", []],
    ["space-explorer", 67, "By space shuttle", []],
    ["space-explorer", 67, "In a space ship", []],
    ["space-explorer", 67, "A spacecraft!", []],
  ])("advances %s from %i with %j", (code, progress, message, history) => {
    const result = new MissionEvaluationService().evaluate(code, progress, message, history);
    expect(result.progress).toBe(progress === 0 ? 33 : progress === 33 ? 67 : 100);
  });
  it("does not count the first animal again, even in the plural", () => {
    const engine = new MissionEvaluationService();
    expect(engine.evaluate("animal-adventure", 67, "Lions!", ["lion"]).progress).toBe(67);
    expect(engine.evaluate("animal-adventure", 67, "Foxes", ["fox"]).progress).toBe(67);
  });
  it("does not advance off-topic, repeat animal, or completed mission", () => {
    const engine = new MissionEvaluationService();
    expect(engine.evaluate("animal-adventure", 0, "Hello", []).progress).toBe(0);
    expect(engine.evaluate("animal-adventure", 67, "dogs", ["dog", "I like dogs"]).progress).toBe(
      67,
    );
    expect(engine.evaluate("animal-adventure", 100, "cat", ["dog"]).completed).toBe(false);
    expect(() => engine.prompt("custom", 0)).toThrow();
    expect(() => engine.prompt("animal-adventure", 25)).toThrow();
  });
  it.each(missionCatalog.map((mission) => [mission.code, mission] as const))(
    "completes %s with its own catalogue hints",
    (code, mission) => {
      const engine = new MissionEvaluationService();
      let progress = 0;
      const history: string[] = [];
      for (const { hint } of mission.objectives) {
        progress = engine.evaluate(code, progress, hint, history).progress;
        history.push(hint);
      }
      expect(progress).toBe(100);
    },
  );
  it("keeps one predicate per catalogue objective", () => {
    for (const mission of missionCatalog)
      expect(missionRules[mission.code]).toHaveLength(mission.objectives.length);
  });
});

describe("mission provider context", () => {
  const engine = new MissionEvaluationService();
  it("uses catalogue prompts, scenario and opening with the avatar name", () => {
    expect(engine.opening("space-explorer", "Max")).toBe(
      "Blast off! I'm Max, your space guide. Look out of the window. What shines at night?",
    );
    expect(engine.context("meet-a-new-friend", 0, 0, "Luna")).toEqual({
      missionObjective: "Can you say hello to me?",
      missionPrompt: "Can you say hello to me?",
      missionContext: {
        code: "meet-a-new-friend",
        scenario: "Luna is new in the park and wants to make a new friend.",
      },
    });
  });
  it("adds the reaction only when the server advanced progress in this turn", () => {
    expect(engine.context("ice-cream-shop", 33, 67, "Luna")).toEqual({
      missionObjective: "Which flavour would you like? Vanilla, chocolate or strawberry?",
      missionPrompt: "Here is your ice cream cone! What do you say?",
      missionContext: {
        code: "ice-cream-shop",
        scenario: "Luna runs a small ice cream shop and is taking an order.",
        reaction: "Yummy choice!",
      },
    });
    expect(engine.context("space-explorer", 67, 100, "Max")).toMatchObject({
      missionPrompt: missionCompletedPrompt,
      missionContext: { reaction: "Exactly! Astronauts fly in rockets." },
    });
    expect(engine.context("space-explorer", 67, 67, "Max").missionContext).not.toHaveProperty(
      "reaction",
    );
  });
});

describe("mission catalogue safety", () => {
  it.each(["Luna", "Max"])("passes provider-output review for every %s text", (avatarName) => {
    const texts = missionCatalog.flatMap((mission) => [
      mission.opening,
      mission.scenario,
      ...mission.objectives.map((objective) => objective.avatarPrompt),
      ...mission.reactions,
      ...mission.reactions.map((reaction) => `${reaction} ${missionCompletedPrompt}`),
    ]);
    for (const text of texts)
      expect(
        screenText(withAvatar(text, avatarName), { source: "provider-output", avatarName }),
        text,
      ).toEqual({ flagged: false });
  });
  it("accepts every objective hint as safe child input", () => {
    for (const mission of missionCatalog)
      for (const objective of mission.objectives)
        expect(screenText(objective.hint), objective.hint).toEqual({ flagged: false });
  });
});

describe("mission mock replies", () => {
  it.each(["Luna", "Max"])(
    "passes provider-output review at every %s mission step",
    async (avatarName) => {
      const engine = new MissionEvaluationService();
      const safety = new SafetyService();
      const mock = new MockAiProvider();
      for (const mission of missionCatalog)
        for (const [current, projected] of [
          [0, 0],
          [0, 33],
          [33, 33],
          [33, 67],
          [67, 67],
          [67, 100],
        ] as const) {
          const output = await mock.generateConversationReply({
            ageBand: "8-10",
            learningLevel: "explorer",
            mode: "guided-mission",
            message: "hello",
            ...engine.context(mission.code, current, projected, avatarName),
          });
          expect(safety.screenOutput(output, avatarName), output.reply).toEqual({
            flagged: false,
          });
        }
    },
  );
});
