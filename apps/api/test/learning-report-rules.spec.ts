import { describe, expect, it } from "vitest";
import { aggregateCorrectionPatterns, correctionPattern } from "../src/progress/correction-pattern";
import { learningWeek, practiceMidnight } from "../src/progress/learning-week";
import { practiceDay } from "../src/gamification/streak-rules";

describe("correctionPattern", () => {
  it("returns only the differing words as written, ignoring case and edge punctuation", () => {
    expect(correctionPattern("I likes cats.", "I like cats.")).toEqual({
      from: "likes",
      to: "like",
    });
    expect(correctionPattern("I HAS a dog!", "I have a dog!")).toEqual({ from: "HAS", to: "have" });
    expect(correctionPattern("I want a apple", "I want an apple")).toEqual({ from: "a", to: "an" });
    // Two distant fixes make a span of five words, which would read like a sentence.
    expect(
      correctionPattern("She like cats and he like dogs", "She likes cats and he likes dogs"),
    ).toBeNull();
    expect(correctionPattern("He like dogs", "He likes dogs")).toEqual({
      from: "like",
      to: "likes",
    });
  });
  it("keeps contractions as whole words", () => {
    expect(correctionPattern("He don't like cats", "He doesn't like cats")).toEqual({
      from: "don't",
      to: "doesn't",
    });
    expect(correctionPattern("I am go", "I'm going")).toEqual({ from: "I am go", to: "I'm going" });
    expect(correctionPattern("I dont know", "I don\u2019t know.")).toEqual({
      from: "dont",
      to: "don\u2019t",
    });
    expect(correctionPattern("It's a cat's toy", "It's the cat's toy")).toEqual({
      from: "a",
      to: "the",
    });
  });
  it("keeps plurals as written, unlike vocabulary matching", () => {
    expect(correctionPattern("I have two cat", "I have two cats")).toEqual({
      from: "cat",
      to: "cats",
    });
  });
  it("widens an empty side by one neighbouring word on both sides", () => {
    expect(correctionPattern("I like cat", "I like a cat")).toEqual({
      from: "like cat",
      to: "like a cat",
    });
    expect(correctionPattern("I want go", "I want to go")).toEqual({
      from: "want go",
      to: "want to go",
    });
    expect(correctionPattern("Dog big", "Dog is big")).toEqual({
      from: "Dog big",
      to: "Dog is big",
    });
    expect(correctionPattern("cats", "I like cats")).toEqual({ from: "cats", to: "I like cats" });
    expect(correctionPattern("I going", "I am going")).toEqual({
      from: "I going",
      to: "I am going",
    });
  });
  it("discards corrections with no word difference or spans longer than four words", () => {
    expect(correctionPattern("I like cats", "I like cats!")).toBeNull();
    expect(correctionPattern("I'm happy", "I\u2019m happy.")).toBeNull();
    expect(correctionPattern("i like cats", "I like cats")).toBeNull();
    expect(
      correctionPattern(
        "Yesterday me go park with friend",
        "Yesterday I went to the park with a friend",
      ),
    ).toBeNull();
    expect(correctionPattern("", "Hello")).toBeNull();
  });
});

describe("aggregateCorrectionPatterns", () => {
  const at = (day: number, hour = 12) => new Date(Date.UTC(2026, 11, day, hour));
  it("groups by pattern, counts, keeps the latest explanation and orders by count then recency", () => {
    const result = aggregateCorrectionPatterns([
      { original: "I LIKES cats", corrected: "I like cats", explanation: "old", at: at(1) },
      { original: "I has a dog", corrected: "I have a dog", explanation: "Use have.", at: at(5) },
      { original: "We Likes it", corrected: "We Like it", explanation: null, at: at(4) },
      { original: "I likes dogs", corrected: "I like dogs", explanation: "Use like.", at: at(3) },
      { original: "a apple", corrected: "an apple", explanation: null, at: at(6) },
      { original: "I want go home now please", corrected: "x", explanation: null, at: at(7) },
    ]);
    expect(result).toEqual([
      // Grouped case-insensitively; text from the most recent correction.
      { from: "Likes", to: "Like", count: 3, explanation: "Use like.", lastSeenAt: at(4) },
      { from: "a", to: "an", count: 1, lastSeenAt: at(6) },
      { from: "has", to: "have", count: 1, explanation: "Use have.", lastSeenAt: at(5) },
    ]);
  });
});

describe("learningWeek in Europe/Madrid", () => {
  const now = new Date("2026-12-10T10:00:00Z"); // Thursday
  it("uses the current Monday by default and links to the neighbouring weeks", () => {
    expect(learningWeek(undefined, now)).toEqual({
      startDay: practiceDay(new Date("2026-12-07T12:00:00Z")),
      from: new Date("2026-12-06T23:00:00Z"),
      to: new Date("2026-12-13T23:00:00Z"),
      weekStart: "2026-12-07",
      previousWeekStart: "2026-11-30",
      nextWeekStart: null,
    });
    expect(learningWeek("2026-11-30", now)?.nextWeekStart).toBe("2026-12-07");
  });
  it("resolves the current week from the Madrid calendar, not UTC", () => {
    // Sunday 23:30 UTC is already Monday 00:30 in Madrid.
    expect(learningWeek(undefined, new Date("2026-12-13T23:30:00Z"))?.weekStart).toBe("2026-12-14");
    expect(learningWeek(undefined, new Date("2026-12-13T22:59:00Z"))?.weekStart).toBe("2026-12-07");
  });
  it("covers 167 hours in the March daylight-saving week", () => {
    const week = learningWeek("2026-03-23", now)!;
    expect(week.from.toISOString()).toBe("2026-03-22T23:00:00.000Z");
    expect(week.to.toISOString()).toBe("2026-03-29T22:00:00.000Z");
    expect((week.to.getTime() - week.from.getTime()) / 3_600_000).toBe(167);
    expect(practiceDay(new Date("2026-03-29T21:59:00Z")) - week.startDay).toBe(6);
    expect(practiceDay(new Date("2026-03-29T22:00:00Z")) - week.startDay).toBe(7);
  });
  it("covers 169 hours in the October daylight-saving week", () => {
    const week = learningWeek("2026-10-19", now)!;
    expect(week.from.toISOString()).toBe("2026-10-18T22:00:00.000Z");
    expect(week.to.toISOString()).toBe("2026-10-25T23:00:00.000Z");
    expect((week.to.getTime() - week.from.getTime()) / 3_600_000).toBe(169);
    expect(practiceMidnight(week.startDay + 6).toISOString()).toBe("2026-10-24T22:00:00.000Z");
  });
  it("rejects non-Mondays, impossible dates, other formats and future weeks", () => {
    for (const value of [
      "2026-12-08",
      "2026-02-30",
      "2026-13-01",
      "7-12-2026",
      "2026-12-7",
      "",
      "2026-12-14",
    ])
      expect(learningWeek(value, now), value).toBeNull();
    expect(learningWeek("2025-12-29", now)?.weekStart).toBe("2025-12-29");
  });
});
