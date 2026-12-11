import { demoProfiles, initialMissions } from "@talkytown/shared";
import { describe, expect, it } from "vitest";
import {
  demoBadgeAwards,
  demoSessions,
  getDemoSessions,
  getDemoSessionXp,
  getDemoTurnTime,
  getDemoVocabulary,
  recentDemoSessions,
} from "../prisma/demo-history";
import { badgeEligibility } from "../src/gamification/badge-rules";
import { learningWeek } from "../src/progress/learning-week";

const asOf = new Date("2026-12-10T10:00:00Z");

describe("demo history", () => {
  it("reconciles cached XP with historical rewards", () => {
    expect(demoSessions).toHaveLength(4);
    expect(getDemoSessions(asOf)).toHaveLength(6);
    for (const profile of demoProfiles) {
      const total = getDemoSessions(asOf)
        .filter((session) => session.alias === profile.alias)
        .reduce((xp, session) => xp + getDemoSessionXp(session), 0);
      expect(total).toBe(profile.xpTotal);
    }
  });

  it("keeps missions eligible for each demo child", () => {
    for (const session of demoSessions.filter((item) => item.missionCode)) {
      const profile = demoProfiles.find((item) => item.alias === session.alias);
      const mission = initialMissions.find((item) => item.code === session.missionCode);
      expect(profile).toBeDefined();
      expect(mission).toBeDefined();
      expect(profile?.age).toBeGreaterThanOrEqual(mission?.minAge ?? Infinity);
      expect(profile?.age).toBeLessThanOrEqual(mission?.maxAge ?? -Infinity);
      expect(session.completionXp).toBe(mission?.estimatedXp);
    }
  });

  it("counts child practice while excluding prompts and unsuccessful corrections", () => {
    const dog = getDemoVocabulary("Sofia", asOf).find((item) => item.term === "dog");
    expect(dog).toMatchObject({ practiceCount: 4, successfulUseCount: 3 });
    expect(dog?.firstSeenAt.toISOString()).toBe("2026-05-16T16:01:30.000Z");
    expect(dog?.lastPracticedAt.toISOString()).toBe("2026-05-17T16:01:30.000Z");
    expect(getDemoVocabulary("Leo", asOf).map((item) => item.term)).toEqual(["hello", "dog"]);
  });

  it("dates Sofia's corrected sessions in the current and previous Madrid weeks", () => {
    for (const now of [
      asOf,
      new Date("2026-12-07T09:00:00Z"), // Monday 10:00 in Madrid
      new Date("2026-12-07T05:00:00Z"), // Monday 06:00 in Madrid
      new Date("2026-12-07T06:01:00Z"), // Monday 07:01 in Madrid
      new Date("2026-12-06T23:02:59Z"), // Monday 00:02:59 in Madrid
      new Date("2026-12-06T23:00:00Z"), // Monday 00:00 in Madrid
      new Date("2026-03-30T08:00:00Z"), // Monday after the March clock change
      new Date("2026-10-26T12:00:00Z"), // Monday after the October clock change
    ]) {
      const [previous, current] = recentDemoSessions(now);
      const week = learningWeek(undefined, now)!;
      const last = learningWeek(week.previousWeekStart, now)!;
      for (const [session, range, corrections] of [
        [current!, week, 2],
        [previous!, last, 3],
      ] as const) {
        expect(session.alias).toBe("Sofia");
        expect(session.missionCode).toBeUndefined();
        expect(
          session.startedAt >= range.from && session.endedAt < range.to,
          now.toISOString(),
        ).toBe(true);
        expect(getDemoTurnTime(session, session.turns.length - 1) <= session.endedAt).toBe(true);
        expect(session.endedAt <= now, now.toISOString()).toBe(true);
        expect(session.turns.filter((turn) => turn.correctedContent)).toHaveLength(corrections);
      }
    }
    expect(recentDemoSessions(asOf)).toEqual(recentDemoSessions(new Date("2026-12-10T20:00:00Z")));
    expect(recentDemoSessions(asOf)[1]?.startedAt.toISOString()).toBe("2026-12-09T16:00:00.000Z");
    expect(getDemoVocabulary("Sofia", asOf).find((item) => item.term === "rabbit")).toMatchObject({
      practiceCount: 3,
      successfulUseCount: 1,
      firstSeenAt: new Date("2026-12-09T16:00:30.000Z"),
    });
  });

  it("teaches «fish» in the previous week so that week shows a new word", () => {
    const [previous] = recentDemoSessions(asOf);
    const fish = getDemoVocabulary("Sofia", asOf).find((item) => item.term === "fish");
    expect(fish).toMatchObject({ practiceCount: 1, successfulUseCount: 0 });
    expect(fish?.firstSeenAt).toEqual(getDemoTurnTime(previous!, 3));
    expect(fish!.firstSeenAt >= previous!.startedAt && fish!.firstSeenAt <= previous!.endedAt).toBe(
      true,
    );
  });

  it("seeds every badge the demo history makes eligible on its eligibility date", () => {
    const sessions = getDemoSessions(asOf).filter((session) => session.alias === "Sofia");
    const practice = sessions.flatMap((session) =>
      session.turns.flatMap((turn, index) =>
        turn.role === "child" && turn.xpAwarded > 0
          ? [
              {
                amount: turn.xpAwarded,
                reason: "practice-turn",
                createdAt: getDemoTurnTime(session, index),
              },
            ]
          : [],
      ),
    );
    const eligible = badgeEligibility(
      {
        practice,
        corrections: sessions.flatMap((session) =>
          session.turns.flatMap((turn, index) =>
            turn.correctedContent ? [getDemoTurnTime(session, index)] : [],
          ),
        ),
        guided: sessions
          .filter((session) => session.missionCode)
          .map((session) => ({
            id: session.key,
            missionCode: session.missionCode!,
            endedAt: session.endedAt,
          })),
      },
      asOf,
    );
    const awards = demoBadgeAwards.filter((award) => award.alias === "Sofia");
    expect(awards.map((award) => award.badgeCode).sort()).toEqual(
      Object.keys(eligible)
        .filter((code) => eligible[code as keyof typeof eligible])
        .sort(),
    );
    expect(awards.find((award) => award.badgeCode === "brave-speaker")?.awardedAt).toEqual(
      eligible["brave-speaker"],
    );
  });
});
