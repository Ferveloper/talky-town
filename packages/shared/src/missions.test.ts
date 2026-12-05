import { describe, expect, it } from "vitest";
import {
  findMissionDefinition,
  initialMissions,
  missionCatalog,
  missionProgressSteps,
  objectiveIndex,
  withAvatar,
} from "./index";

describe("mission catalogue", () => {
  it("keeps the four seeded missions with their XP rewards", () => {
    expect(missionCatalog.map((mission) => [mission.code, mission.estimatedXp])).toEqual([
      ["meet-a-new-friend", 25],
      ["animal-adventure", 30],
      ["ice-cream-shop", 40],
      ["space-explorer", 50],
    ]);
  });

  it("uses unique objective keys within each mission", () => {
    for (const mission of missionCatalog) {
      const keys = mission.objectives.map((objective) => objective.key);
      expect(new Set(keys).size).toBe(keys.length);
    }
  });

  it("opens each mission with its first objective prompt", () => {
    for (const mission of missionCatalog)
      expect(mission.opening.endsWith(mission.objectives[0].avatarPrompt)).toBe(true);
  });

  it("derives initialMissions from the catalogue without presentation fields", () => {
    expect(initialMissions).toEqual(
      missionCatalog.map(({ code, title, description, minAge, maxAge, estimatedXp }) => ({
        code,
        title,
        description,
        minAge,
        maxAge,
        estimatedXp,
      })),
    );
    for (const mission of initialMissions)
      expect(Object.keys(mission).sort()).toEqual(
        ["code", "description", "estimatedXp", "maxAge", "minAge", "title"].sort(),
      );
  });

  it("keeps the Animal Adventure prompts pinned by safety tests", () => {
    expect(
      findMissionDefinition("animal-adventure")?.objectives.map((item) => item.avatarPrompt),
    ).toEqual(["Name an animal.", "What animal do you like?", "Name a different animal."]);
  });

  it("finds definitions by code only", () => {
    expect(findMissionDefinition("space-explorer")?.icon).toBe("🚀");
    expect(findMissionDefinition("unknown")).toBeUndefined();
  });
});

describe("mission progress helpers", () => {
  it.each([
    [0, 0],
    [33, 1],
    [67, 2],
    [100, 3],
    [50, 1],
    [-1, 0],
    [120, 3],
  ])("maps progress %i to objective index %i", (progress, index) => {
    expect(objectiveIndex(progress)).toBe(index);
  });

  it("indexes every persisted step", () => {
    expect(missionProgressSteps.map(objectiveIndex)).toEqual([0, 1, 2, 3]);
  });

  it("replaces every avatar placeholder", () => {
    expect(withAvatar("{avatar} says hi. I'm {avatar}.", "Luna")).toBe("Luna says hi. I'm Luna.");
    expect(withAvatar("No placeholder.", "Max")).toBe("No placeholder.");
  });
});
