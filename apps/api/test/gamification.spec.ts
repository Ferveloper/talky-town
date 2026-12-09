import { describe, expect, it } from "vitest";
import { practiceXp } from "../src/gamification/gamification-rules";
import { canonicalVocabulary, practicedTerms } from "../src/gamification/vocabulary-rules";
import { PersistenceIds } from "../src/common/persistence-ids.service";
describe("authoritative reward rules and centralized IDs", () => {
  it("rewards effort, not correction or numeric noise", () => {
    expect(practiceXp("I likes dogs")).toBe(5);
    expect(practiceXp("I like dogs")).toBe(5);
    expect(practiceXp("123 !")).toBe(0);
  });
  it("counts canonical terms once, with boundaries, plurals and phrases", () => {
    expect(practicedTerms("DOG dogs dog ice cream")).toEqual(["dog", "ice cream"]);
    expect(practicedTerms("dogma catalogue")).toEqual([]);
  });
  it("includes Phase 10 mission words in the canonical vocabulary on purpose", () => {
    expect(canonicalVocabulary).toHaveLength(65);
    expect(practicedTerms("Hey friend, my name is Sam")).toEqual(["hey", "friend", "name"]);
    expect(practicedTerms("A chocolate cone, please. Thank you! Thanks")).toEqual([
      "chocolate",
      "please",
      "thank you",
      "thanks",
      "cone",
    ]);
    expect(practicedTerms("My favorite flavor")).toEqual(["flavour"]);
    expect(practicedTerms("Astronauts see stars, planets and Mars from rockets")).toEqual([
      "star",
      "planet",
      "rocket",
      "mars",
      "astronaut",
      "see",
    ]);
  });
  it("recognises common zoo and farm animals and their plurals", () => {
    expect(practicedTerms("A monkey, two mice, foxes and fishes")).toEqual([
      "fish",
      "monkey",
      "fox",
      "mouse",
    ]);
    expect(practicedTerms("Sheep and a spaceship")).toEqual(["sheep", "spaceship"]);
  });
  it("scopes every deterministic ID without hashing messages", () => {
    const ids = new PersistenceIds();
    const operation = ids.operation("session", "request");
    expect(ids.operation("session", "request")).toBe(operation);
    expect(ids.operation("other", "request")).not.toBe(operation);
    expect(ids.turn(operation, "child")).not.toBe(ids.turn(operation, "avatar"));
    expect(ids.practiceXp(operation)).not.toBe(ids.safety(operation));
    expect(ids.completionXp("session")).toBe(ids.completionXp("session"));
  });
});
