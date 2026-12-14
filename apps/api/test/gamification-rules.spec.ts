import { describe, expect, it } from "vitest";
import { levelProgress } from "../src/gamification/gamification-rules";
import { streakDays, threeDayAchievementAt } from "../src/gamification/streak-rules";
import {
  badgeEligibility,
  genuineCorrection,
  type BadgeEvidence,
} from "../src/gamification/badge-rules";
import { badgeCatalog, synchronizeBadgeCatalog } from "../src/gamification/badge-catalog";
import { memoryPrisma } from "./helpers/memory-prisma";
const practice = (...dates: string[]) =>
  dates.map((date) => ({ amount: 5, reason: "practice-turn", createdAt: new Date(date) }));
describe("Phase 7 pure rules and independent catalog", () => {
  it.each([
    [0, 1, 0],
    [49, 1, 49],
    [50, 2, 0],
    [99, 2, 49],
    [100, 3, 0],
    [149, 3, 49],
    [150, 4, 0],
  ])("derives level at %s XP", (xp, level, into) => {
    expect(levelProgress(xp)).toEqual({
      gamificationLevel: level,
      levelProgress: { xpIntoLevel: into, xpToNextLevel: 50 - into, xpPerLevel: 50 },
    });
  });
  it("counts days, preserves yesterday, resets after gap and ignores nonpractice", () => {
    const events = practice(
      "2026-05-16T12:00Z",
      "2026-05-16T20:00Z",
      "2026-05-17T12:00Z",
      "2026-05-18T12:00Z",
    );
    expect(streakDays([], new Date("2026-05-19T12:00Z"))).toBe(0);
    expect(streakDays(events, new Date("2026-05-18T13:00Z"))).toBe(3);
    expect(streakDays(events, new Date("2026-05-19T12:00Z"))).toBe(3);
    expect(streakDays(events, new Date("2026-05-20T12:00Z"))).toBe(0);
    expect(threeDayAchievementAt(events, new Date("2026-10-11T12:00Z"))).toEqual(
      new Date("2026-05-18T12:00Z"),
    );
    expect(
      streakDays(
        [
          { ...events[0]!, reason: "mission-completed" },
          { ...events[0]!, amount: 0 },
        ],
        new Date("2026-05-16T21:00Z"),
      ),
    ).toBe(0);
  });
  it.each([
    ["2026-01-31T12:00Z", "2026-02-01T12:00Z"],
    ["2026-12-31T12:00Z", "2027-01-01T12:00Z"],
    ["2028-02-28T12:00Z", "2028-02-29T12:00Z"],
    ["2026-03-28T23:00Z", "2026-03-29T22:00Z"],
    ["2026-10-24T22:00Z", "2026-10-25T23:00Z"],
  ])("uses calendar boundaries %s -> %s", (first, second) => {
    expect(streakDays(practice(first, second), new Date(second))).toBe(2);
  });
  it("handles midnight, repeated fall-back hour and future dates", () => {
    expect(
      streakDays(
        practice("2026-05-19T21:59:59Z", "2026-05-19T22:00Z"),
        new Date("2026-05-19T22:01Z"),
      ),
    ).toBe(2);
    expect(
      streakDays(practice("2026-10-25T00:30Z", "2026-10-25T01:30Z"), new Date("2026-10-25T12:00Z")),
    ).toBe(1);
    expect(streakDays(practice("2026-05-20T12:00Z"), new Date("2026-05-19T12:00Z"))).toBe(0);
  });
  it("uses accepted event counts and repeated guided sessions, not XP thresholds", () => {
    const events = practice(...Array<string>(10).fill("2026-05-18T12:00Z"));
    events[0]!.amount = 100;
    const evidence = {
      practice: events,
      corrections: [new Date("2026-05-18T12:00Z")],
      guided: [1, 2, 3].map((id) => ({
        id: String(id),
        missionCode: "animal-adventure",
        endedAt: new Date("2026-05-18T12:00Z"),
      })),
    };
    const earned = badgeEligibility(evidence, new Date("2026-05-19T12:00Z"));
    expect(Object.values(earned).filter(Boolean)).toHaveLength(6);
    expect(
      badgeEligibility(
        { ...evidence, practice: events.slice(0, 9), guided: evidence.guided.slice(0, 2) },
        new Date("2026-05-19T12:00Z"),
      )["brave-speaker"],
    ).toBeUndefined();
    expect(genuineCorrection(" I   like dogs ", "I like dogs")).toBe(false);
    expect(genuineCorrection("I likes dogs", "I like dogs")).toBe(true);
    expect(genuineCorrection("dog", null)).toBe(false);
  });
  it("installs fresh catalog, repeats without changes and preserves awards/profiles", async () => {
    const memory = memoryPrisma();
    memory.rows("badge").splice(0);
    expect(await synchronizeBadgeCatalog(memory.db)).toHaveLength(7);
    const first = structuredClone(memory.rows("badge"));
    expect(await synchronizeBadgeCatalog(memory.db)).toEqual([]);
    expect(memory.rows("badge")).toEqual(first);
    memory.rows("childBadge").push({
      id: "award",
      childProfileId: "owned",
      badgeId: first[0]!.id,
      source: "runtime",
      awardedAt: new Date("2026-05-18T12:00Z"),
    });
    const awards = structuredClone(memory.rows("childBadge"));
    memory.rows("badge")[0]!.description = "old description";
    expect(await synchronizeBadgeCatalog(memory.db)).toEqual([badgeCatalog[0]!.code]);
    expect(memory.rows("childBadge")).toEqual(awards);
    expect(memory.rows("childProfile")).toEqual([]);
  });
});

describe("badge eligibility tables (threshold, threshold minus one, negative)", () => {
  const asOf = new Date("2026-05-30T12:00Z");
  const day = (n: number) => `2026-05-${String(10 + n).padStart(2, "0")}T12:00Z`;
  const same = (count: number) => practice(...Array<string>(count).fill(day(0)));
  const guided = (count: number, missionCode = "meet-a-new-friend") =>
    Array.from({ length: count }, (_, index) => ({
      id: String(index + 1),
      missionCode,
      endedAt: new Date(day(index)),
    }));
  const empty: BadgeEvidence = { practice: [], guided: [], corrections: [] };
  const earned = (evidence: Partial<typeof empty>, code: string) =>
    (badgeEligibility({ ...empty, ...evidence }, asOf) as Record<string, Date | undefined>)[code];

  it.each([
    ["first-talk", "exact (1 turn)", { practice: same(1) }, true],
    ["first-talk", "minus one (0 turns)", { practice: [] }, false],
    [
      "first-talk",
      "negative (zero-XP and non-practice events)",
      {
        practice: [
          { amount: 0, reason: "practice-turn", createdAt: new Date(day(0)) },
          { amount: 5, reason: "mission-completed", createdAt: new Date(day(0)) },
        ],
      },
      false,
    ],
    ["brave-speaker", "exact (10 turns)", { practice: same(10) }, true],
    ["brave-speaker", "minus one (9 turns)", { practice: same(9) }, false],
    [
      "brave-speaker",
      "negative (10 events but one rejected)",
      {
        practice: [...same(9), { amount: 0, reason: "practice-turn", createdAt: new Date(day(0)) }],
      },
      false,
    ],
    ["mission-complete", "exact (1 guided)", { guided: guided(1) }, true],
    ["mission-complete", "minus one (0 guided)", { guided: [] }, false],
    ["mission-complete", "negative (only practice)", { practice: same(20) }, false],
    ["mission-hero", "exact (3 guided)", { guided: guided(3) }, true],
    ["mission-hero", "minus one (2 guided)", { guided: guided(2) }, false],
    ["mission-hero", "negative (only practice)", { practice: same(20) }, false],
    ["animal-explorer", "exact (animal mission)", { guided: guided(1, "animal-adventure") }, true],
    ["animal-explorer", "minus one (no guided)", { guided: [] }, false],
    [
      "animal-explorer",
      "negative (other missions)",
      { guided: guided(5, "space-explorer") },
      false,
    ],
    ["kind-corrector", "exact (1 correction)", { corrections: [new Date(day(0))] }, true],
    ["kind-corrector", "minus one (0 corrections)", { corrections: [] }, false],
    [
      "kind-corrector",
      "negative (correction after asOf)",
      { corrections: [new Date("2026-06-30T12:00Z")] },
      false,
    ],
    [
      "three-day-streak",
      "exact (3 consecutive days)",
      { practice: practice(day(0), day(1), day(2)) },
      true,
    ],
    ["three-day-streak", "minus one (2 days)", { practice: practice(day(0), day(1)) }, false],
    [
      "three-day-streak",
      "negative (gap in days)",
      { practice: practice(day(0), day(1), day(3)) },
      false,
    ],
  ] as const)("%s: %s", (code, _label, evidence, expected) => {
    expect(earned(evidence as Partial<typeof empty>, code) !== undefined).toBe(expected);
  });

  it("awards each badge at the instant of the threshold event", () => {
    expect(
      earned(
        { practice: practice(...Array.from({ length: 10 }, (_, i) => day(i % 2 === 0 ? 0 : 1))) },
        "brave-speaker",
      ),
    ).toEqual(new Date(day(1)));
    expect(earned({ guided: guided(3) }, "mission-hero")).toEqual(new Date(day(2)));
  });
});
