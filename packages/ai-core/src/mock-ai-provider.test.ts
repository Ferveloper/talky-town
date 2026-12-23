import { describe, expect, it } from "vitest";
import { missionCatalog } from "@talkytown/shared";
import {
  createMockAiProvider,
  MockAiProvider,
  mockCorrection,
  validateAiResponse,
  type ConversationRequest,
} from "./index";
describe("MockAiProvider", () => {
  it.each(["What is your name?", "My mother uses a phone", "Can you address this question?"])(
    "allows educational language: %s",
    async (message) => {
      const output = await new MockAiProvider().generateConversationReply({
        ageBand: "8-10",
        learningLevel: "starter",
        mode: "free-talk",
        message,
      });
      expect(output.safety.flagged).toBe(false);
    },
  );
  it("creates a provider that needs no key and gives the same answer every time", async () => {
    const input = {
      ageBand: "5-7" as const,
      learningLevel: "starter" as const,
      mode: "free-talk" as const,
      message: "I like dogs",
    };
    const first = await createMockAiProvider().generateConversationReply(input);
    expect(createMockAiProvider().id).toBe("mock");
    expect(first).toEqual(await createMockAiProvider().generateConversationReply(input));
    expect(() => validateAiResponse(first, input.message)).not.toThrow();
  });
  it("returns deterministic gentle correction without rewards", async () => {
    const provider = new MockAiProvider();
    const input = {
      ageBand: "8-10" as const,
      learningLevel: "explorer" as const,
      mode: "guided-mission" as const,
      missionPrompt: "Name a different animal.",
      message: "I likes dogs",
    };
    const response = await provider.generateConversationReply(input);
    expect(response).toEqual(await provider.generateConversationReply(input));
    expect(response.correction).toEqual({
      needed: true,
      original: "I likes dogs",
      corrected: "I like dogs",
      explanation: 'Use "like" with "I".',
    });
    expect(response.reply).not.toContain(input.message);
    expect(response).not.toHaveProperty("xp");
    expect(response).not.toHaveProperty("missionProgress");
  });
  it("defensively redirects personal-data topics", async () => {
    const response = await new MockAiProvider().generateConversationReply({
      ageBand: "5-7",
      learningLevel: "starter",
      mode: "free-talk",
      message: "What is your phone number?",
    });
    expect(response.safety.flagged).toBe(true);
    expect(response.reply).not.toContain("phone");
  });
  it("adapts prompt to proficiency while preserving simple young-child correction", async () => {
    const provider = new MockAiProvider();
    const response = await provider.generateConversationReply({
      ageBand: "5-7",
      learningLevel: "hero",
      mode: "free-talk",
      message: "I likes dogs",
    });
    expect(response.correction?.needed && response.correction.explanation).toBe('Say "I like".');
    expect(response.reply).toContain("Why do you like");
    expect((await provider.checkStatus()).available).toBe(true);
  });
  describe("guided missions", () => {
    const base: ConversationRequest = {
      ageBand: "8-10",
      learningLevel: "explorer",
      mode: "guided-mission",
      message: "Mars is red",
      missionObjective: "What colour is Mars?",
      missionPrompt: "How do astronauts travel?",
      missionContext: { code: "space-explorer", scenario: "Max is guiding a safe space trip." },
    };
    it("acknowledges an advanced objective and asks the next server prompt", async () => {
      const provider = new MockAiProvider();
      const input = {
        ...base,
        missionContext: { ...base.missionContext!, reaction: "Right! Mars is the red planet." },
      };
      const response = await provider.generateConversationReply(input);
      expect(response).toEqual(await provider.generateConversationReply(input));
      expect(response).toMatchObject({
        reply: "Right! Mars is the red planet. How do astronauts travel?",
        correction: { needed: false },
        avatarEmotion: "happy",
        safety: { flagged: false },
      });
    });
    it("invites another try when the server did not advance", async () => {
      const response = await new MockAiProvider().generateConversationReply({
        ...base,
        message: "Mars is blue",
        missionPrompt: "What colour is Mars?",
      });
      expect(response.reply).toBe("Let's try again! What colour is Mars?");
      expect(response.avatarEmotion).toBe("encouraging");
    });
    it("closes the mission with the last reaction and the completion prompt", async () => {
      const response = await new MockAiProvider().generateConversationReply({
        ...base,
        message: "In a rocket",
        missionPrompt: "Great work! You completed the mission.",
        missionContext: {
          ...base.missionContext!,
          reaction: "Exactly! Astronauts fly in rockets.",
        },
      });
      expect(response.reply).toBe(
        "Exactly! Astronauts fly in rockets. Great work! You completed the mission.",
      );
    });
    it("keeps corrections while guiding a mission", async () => {
      const response = await new MockAiProvider().generateConversationReply({
        ...base,
        message: "I likes dogs",
      });
      expect(response.correction).toMatchObject({ needed: true, corrected: "I like dogs" });
      expect(response.avatarEmotion).toBe("thinking");
    });
    it("replies differently for every mission", async () => {
      const provider = new MockAiProvider();
      const replies = await Promise.all(
        missionCatalog.map(
          async (mission) =>
            (
              await provider.generateConversationReply({
                ...base,
                message: "hello",
                missionPrompt: mission.objectives[1].avatarPrompt,
                missionContext: {
                  code: mission.code,
                  scenario: mission.scenario,
                  reaction: mission.reactions[0],
                },
              })
            ).reply,
        ),
      );
      expect(new Set(replies).size).toBe(missionCatalog.length);
    });
    it("leaves free talk unchanged", async () => {
      const response = await new MockAiProvider().generateConversationReply({
        ageBand: "8-10",
        learningLevel: "explorer",
        mode: "free-talk",
        message: "dog",
      });
      expect(response.reply).toBe("Nice practice! What animal do you like?");
    });
  });
});
describe("mockCorrection", () => {
  const correct = (message: string, ageBand: "5-7" | "8-10" | "11-12" = "8-10") =>
    mockCorrection(message, ageBand);
  it.each([
    ["I has a dog", "I have a dog", 'Use "have" with "I".'],
    ["I want a apple", "I want an apple", 'Use "an" before a vowel sound.'],
    ["A elephant is big", "An elephant is big", 'Use "an" before a vowel sound.'],
    ["She like cats", "She likes cats", 'Use "likes" with he, she and it.'],
    ["I think she like cats", "I think she likes cats", 'Use "likes" with he, she and it.'],
    [
      "My cat is cute and it like milk.",
      "My cat is cute and it likes milk.",
      'Use "likes" with he, she and it.',
    ],
    ["It like fish.", "It likes fish.", 'Use "likes" with he, she and it.'],
    ["I want a ice cream", "I want an ice cream", 'Use "an" before a vowel sound.'],
    ["A owl and a egg", "An owl and an egg", 'Use "an" before a vowel sound.'],
    [
      "he like pizza and it like milk",
      "he likes pizza and it likes milk",
      'Use "likes" with he, she and it.',
    ],
  ])("corrects %s", (message, corrected, explanation) => {
    expect(correct(message)).toEqual({ needed: true, original: message, corrected, explanation });
  });
  it("applies every rule and explains the first one in rule order", () => {
    expect(correct("I has a elephant and she like it. I likes it!")).toEqual({
      needed: true,
      original: "I has a elephant and she like it. I likes it!",
      corrected: "I have an elephant and she likes it. I like it!",
      explanation: 'Use "like" with "I".',
    });
    expect(correct("I has a apple", "5-7")).toMatchObject({
      corrected: "I have an apple",
      explanation: 'Say "I have".',
    });
    expect(correct("a owl", "5-7")).toMatchObject({ explanation: 'Say "an apple".' });
    expect(correct("he like dogs", "5-7")).toMatchObject({ explanation: 'Say "she likes".' });
  });
  it.each([
    "I have a dog",
    "I like a unicorn",
    "a useful toy",
    "I want a banana",
    "Voy a ir al parque",
    "Voy a escuchar música",
    "Vamos a usar el lápiz",
    "The letter a is easy",
    "She likes cats",
    "Does it like fish?",
    "Doesn't she like cats?",
    "Why does he like dogs?",
    "Will she like it?",
    "Would he like an apple?",
    "I want it to like me",
    "I like it like this",
    "I don't know if they like it",
    "I liked it",
    "an apple",
    "Has he got a cat?",
  ])("leaves correct or out-of-scope text alone: %s", (message) => {
    expect(correct(message)).toEqual({ needed: false });
  });
  it("returns a correction accepted by the strict response validator", async () => {
    const message = "  I has a apple ";
    const response = await new MockAiProvider().generateConversationReply({
      ageBand: "11-12",
      learningLevel: "hero",
      mode: "free-talk",
      message,
    });
    expect(response.correction).toMatchObject({ original: message });
    // The strict schema keeps original exact and trims the corrected text.
    expect(validateAiResponse(response, message).correction).toMatchObject({
      original: message,
      corrected: "I have an apple",
    });
    expect(response.avatarEmotion).toBe("thinking");
  });
});
