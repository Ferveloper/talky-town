import { initialMissions, normalizeVocabularyTerm } from "@talkytown/shared";
import { practiceDay } from "../src/gamification/streak-rules";
import { mondayOf, practiceMidnight } from "../src/progress/learning-week";

type DemoTurn = {
  role: "child" | "avatar";
  content: string;
  xpAwarded: number;
  correctedContent?: string;
  correctionExplanation?: string;
};

type DemoSession = {
  key: string;
  alias: string;
  avatarCode: string;
  missionCode?: string;
  startedAt: Date;
  endedAt: Date;
  completionXp: number;
  /** Time between turns; 30 seconds unless the session must fit before the seed clock. */
  turnStepMs?: number;
  turns: DemoTurn[];
};

function missionReward(code: string): number {
  const mission = initialMissions.find((item) => item.code === code);
  if (!mission) throw new Error(`Unknown demo mission: ${code}`);
  return mission.estimatedXp;
}

export const demoSessions: DemoSession[] = [
  {
    key: "greetings",
    alias: "Sofia",
    avatarCode: "luna",
    startedAt: new Date("2026-05-16T16:00:00.000Z"),
    endedAt: new Date("2026-05-16T16:04:00.000Z"),
    completionXp: 0,
    turns: [
      { role: "avatar", content: "Let's say hello!", xpAwarded: 0 },
      { role: "child", content: "Hello!", xpAwarded: 5 },
      { role: "avatar", content: "Say hello to a dog.", xpAwarded: 0 },
      { role: "child", content: "Hello, dog!", xpAwarded: 5 },
      { role: "avatar", content: "Great! Try it again.", xpAwarded: 0 },
      { role: "child", content: "Hello, dog!", xpAwarded: 10 },
    ],
  },
  {
    key: "animals",
    alias: "Sofia",
    avatarCode: "luna",
    missionCode: "animal-adventure",
    startedAt: new Date("2026-05-17T16:00:00.000Z"),
    endedAt: new Date("2026-05-17T16:04:00.000Z"),
    completionXp: missionReward("animal-adventure"),
    turns: [
      { role: "avatar", content: "What animal do you like?", xpAwarded: 0 },
      {
        role: "child",
        content: "I likes a dog.",
        xpAwarded: 5,
        correctedContent: "I like a dog.",
        correctionExplanation: 'Use "like" with "I".',
      },
      { role: "avatar", content: "Nice! Say: I like a dog.", xpAwarded: 0 },
      { role: "child", content: "I like a dog.", xpAwarded: 5 },
      { role: "avatar", content: "Great! What other animal do you like?", xpAwarded: 0 },
      { role: "child", content: "I like a cat.", xpAwarded: 5 },
    ],
  },
  {
    key: "space",
    alias: "Sofia",
    avatarCode: "max",
    missionCode: "space-explorer",
    startedAt: new Date("2026-05-18T16:00:00.000Z"),
    endedAt: new Date("2026-05-18T16:04:00.000Z"),
    completionXp: missionReward("space-explorer"),
    turns: [
      { role: "avatar", content: "Say hello to our space bird!", xpAwarded: 0 },
      { role: "child", content: "Hello, bird!", xpAwarded: 1 },
      { role: "avatar", content: "What can our bird see?", xpAwarded: 0 },
      { role: "child", content: "The bird sees a star.", xpAwarded: 2 },
      { role: "avatar", content: "What color is it?", xpAwarded: 0 },
      { role: "child", content: "It is yellow.", xpAwarded: 2 },
      { role: "avatar", content: "Can you see the moon?", xpAwarded: 0 },
      // Tenth accepted practice turn: Brave Speaker keeps a fixed historical award date.
      { role: "child", content: "I see the moon.", xpAwarded: 5 },
    ],
  },
  {
    key: "first-friend",
    alias: "Leo",
    avatarCode: "max",
    missionCode: "meet-a-new-friend",
    startedAt: new Date("2026-05-18T15:00:00.000Z"),
    endedAt: new Date("2026-05-18T15:03:00.000Z"),
    completionXp: missionReward("meet-a-new-friend"),
    turns: [
      { role: "avatar", content: "Let's say hello!", xpAwarded: 0 },
      { role: "child", content: "Hello!", xpAwarded: 5 },
      { role: "avatar", content: "Great! Say: hello, dog.", xpAwarded: 0 },
      { role: "child", content: "Hello, dog!", xpAwarded: 5 },
    ],
  },
];

const MINUTE_MS = 60_000;
const HOUR_MS = 60 * MINUTE_MS;
const SESSION_MS = 3 * MINUTE_MS;
/**
 * Timing of the recent current-week session, anchored to the Madrid calendar day of the
 * seed clock so that repeated seeds and verification on the same day agree. Every instant
 * stays inside the current week and not after the clock: yesterday at 17:00; on Mondays
 * 07:00 from 07:03, 00:00 from 00:03, and before 00:03 all turns at Monday 00:00.
 */
function currentWeekTiming(asOf: Date): { start: Date; stepMs: number } {
  const today = practiceDay(asOf);
  if (today > mondayOf(today))
    return {
      start: new Date(practiceMidnight(today - 1).getTime() + 17 * HOUR_MS),
      stepMs: 30_000,
    };
  const midnight = practiceMidnight(today).getTime();
  const morning = midnight + 7 * HOUR_MS;
  if (asOf.getTime() >= morning + SESSION_MS) return { start: new Date(morning), stepMs: 30_000 };
  if (asOf.getTime() >= midnight + SESSION_MS) return { start: new Date(midnight), stepMs: 30_000 };
  return { start: new Date(midnight), stepMs: 0 };
}
/**
 * Sofia's two recent free-talk sessions with gentle corrections (Phase 11): Wednesday of the
 * previous week at 17:00 and the current week, both relative to the seed clock in Europe/Madrid.
 */
export function recentDemoSessions(asOf: Date): DemoSession[] {
  const previousStart = new Date(
    practiceMidnight(mondayOf(practiceDay(asOf)) - 5).getTime() + 17 * HOUR_MS,
  );
  const current = currentWeekTiming(asOf);
  const minutes = (start: Date, count: number) => new Date(start.getTime() + count * MINUTE_MS);
  return [
    {
      key: "previous-week-pets",
      alias: "Sofia",
      avatarCode: "luna",
      startedAt: previousStart,
      endedAt: minutes(previousStart, 3),
      completionXp: 0,
      turns: [
        { role: "avatar", content: "What animal do you like?", xpAwarded: 0 },
        {
          role: "child",
          content: "I likes cats.",
          xpAwarded: 5,
          correctedContent: "I like cats.",
          correctionExplanation: 'Use "like" with "I".',
        },
        { role: "avatar", content: "Nice! Do you have a pet?", xpAwarded: 0 },
        {
          role: "child",
          content: "I has a fish.",
          xpAwarded: 5,
          correctedContent: "I have a fish.",
          correctionExplanation: 'Use "have" with "I".',
        },
        { role: "avatar", content: "Great! What does your fish eat?", xpAwarded: 0 },
        {
          role: "child",
          content: "It eats a apple.",
          xpAwarded: 5,
          correctedContent: "It eats an apple.",
          correctionExplanation: 'Use "an" before a vowel sound.',
        },
      ],
    },
    {
      key: "current-week-rabbit",
      alias: "Sofia",
      avatarCode: "luna",
      startedAt: current.start,
      endedAt: new Date(current.start.getTime() + (current.stepMs ? SESSION_MS : 0)),
      turnStepMs: current.stepMs,
      completionXp: 0,
      turns: [
        { role: "avatar", content: "Tell me about an animal.", xpAwarded: 0 },
        {
          role: "child",
          content: "I likes my rabbit.",
          xpAwarded: 5,
          correctedContent: "I like my rabbit.",
          correctionExplanation: 'Use "like" with "I".',
        },
        { role: "avatar", content: "Lovely! What is your rabbit like?", xpAwarded: 0 },
        { role: "child", content: "My rabbit is small.", xpAwarded: 5 },
        { role: "avatar", content: "So cute! Tell me one more thing.", xpAwarded: 0 },
        {
          role: "child",
          content: "I has a big rabbit.",
          xpAwarded: 5,
          correctedContent: "I have a big rabbit.",
          correctionExplanation: 'Use "have" with "I".',
        },
      ],
    },
  ];
}
/** Fixed May history plus the recent sessions for the seed clock. */
export function getDemoSessions(asOf: Date): DemoSession[] {
  return [...demoSessions, ...recentDemoSessions(asOf)];
}

export const demoBadgeAwards = [
  { alias: "Sofia", badgeCode: "first-talk", awardedAt: new Date("2026-05-16T16:00:30Z") },
  { alias: "Sofia", badgeCode: "animal-explorer", awardedAt: new Date("2026-05-17T16:04:00Z") },
  { alias: "Sofia", badgeCode: "three-day-streak", awardedAt: new Date("2026-05-18T16:04:00Z") },
  { alias: "Sofia", badgeCode: "kind-corrector", awardedAt: new Date("2026-05-17T16:00:30Z") },
  { alias: "Sofia", badgeCode: "mission-complete", awardedAt: new Date("2026-05-17T16:04:00Z") },
  { alias: "Sofia", badgeCode: "brave-speaker", awardedAt: new Date("2026-05-18T16:03:30Z") },
  { alias: "Leo", badgeCode: "first-talk", awardedAt: new Date("2026-05-18T15:00:30Z") },
  { alias: "Leo", badgeCode: "mission-complete", awardedAt: new Date("2026-05-18T15:03:00Z") },
];

const vocabularyTerms: Record<string, string[]> = {
  Sofia: ["dog", "cat", "bird", "hello", "rabbit", "fish"],
  Leo: ["hello", "dog"],
};

export function getDemoTurnTime(session: DemoSession, turnIndex: number): Date {
  return new Date(session.startedAt.getTime() + turnIndex * (session.turnStepMs ?? 30_000));
}

export function getDemoSessionXp(session: DemoSession): number {
  return session.turns.reduce((total, turn) => total + turn.xpAwarded, session.completionXp);
}

export function getDemoVocabulary(alias: string, asOf: Date) {
  const childTurns = getDemoSessions(asOf)
    .filter((session) => session.alias === alias)
    .flatMap((session) =>
      session.turns.flatMap((turn, index) =>
        turn.role === "child" ? [{ ...turn, practicedAt: getDemoTurnTime(session, index) }] : [],
      ),
    );

  // These English fixtures count each term once per child turn, not avatar prompts.
  return (vocabularyTerms[alias] ?? []).map((term) => {
    const normalizedTerm = normalizeVocabularyTerm(term);
    const practices = childTurns.filter((turn) => {
      const words: readonly string[] = normalizeVocabularyTerm(turn.content).match(/[a-z]+/g) ?? [];
      return words.includes(normalizedTerm);
    });
    const first = practices.at(0);
    const last = practices.at(-1);
    if (!first || !last) {
      throw new Error(`Missing demo practice for ${alias}: ${term}`);
    }

    return {
      language: "en",
      term,
      normalizedTerm,
      practiceCount: practices.length,
      successfulUseCount: practices.filter((turn) => !turn.correctedContent).length,
      firstSeenAt: first.practicedAt,
      lastPracticedAt: last.practicedAt,
    };
  });
}
