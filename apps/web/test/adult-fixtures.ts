import type {
  ChildProfileResponse,
  LearningReportResponse,
  ProgressResponse,
  SessionResponse,
  SessionSummaryResponse,
  TurnResponse,
  VocabularyItemSummary,
} from "@talkytown/shared";

export const profile: ChildProfileResponse = {
  id: "profile",
  alias: "Sofía",
  age: 8,
  ageBand: "8-10",
  nativeLanguage: "es",
  targetLanguage: "en",
  learningLevel: "explorer",
  avatarCode: "luna",
  xpTotal: 120,
  gamificationLevel: 3,
  streakDays: 3,
};
export const session: SessionResponse = {
  id: "session",
  childProfileId: "profile",
  avatarCode: "luna",
  missionCode: "animal-adventure",
  mode: "guided-mission",
  status: "completed",
  missionProgress: 100,
  xpEarned: 45,
  aiProviderType: "mock",
  aiModel: "talkytown-mock",
  startedAt: "2026-12-10T08:00:00Z",
  endedAt: "2026-12-10T08:10:00Z",
};
export function vocabulary(count: number): VocabularyItemSummary[] {
  return Array.from({ length: count }, (_, index) => ({
    id: `word-${index}`,
    childProfileId: "profile",
    language: "en",
    term: `word${index + 1}`,
    normalizedTerm: `word${index + 1}`,
    practiceCount: index + 1,
    successfulUseCount: index,
    firstSeenAt: "2026-12-01T10:00:00Z",
    lastPracticedAt: "2026-12-09T10:00:00Z",
  }));
}
export const progress: ProgressResponse = {
  childProfileId: "profile",
  learningLevel: "explorer",
  streakDays: 3,
  xpTotal: 120,
  gamificationLevel: 3,
  levelProgress: { xpIntoLevel: 20, xpToNextLevel: 30, xpPerLevel: 50 },
  practiceTimezone: "Europe/Madrid",
  badgeCatalog: [
    {
      code: "first-chat",
      title: "First Chat",
      description: "Finish a first conversation.",
      icon: "message-circle",
      unlocked: true,
      awardedAt: "2026-12-10T08:00:00Z",
    },
  ],
  completedSessions: 5,
  completedMissionCount: 2,
  completedMissionCodes: ["animal-adventure", "ice-cream-shop"],
  badges: [{ code: "first-chat", title: "First Chat", awardedAt: "2026-12-10T08:00:00Z" }],
  vocabulary: vocabulary(3),
  lastPracticedAt: "2026-12-10T08:10:00Z",
  recentSessions: [session],
};
export const report: LearningReportResponse = {
  week: {
    weekStart: "2026-12-07",
    from: "2026-12-06T23:00:00.000Z",
    to: "2026-12-13T23:00:00.000Z",
    timezone: "Europe/Madrid",
    previousWeekStart: "2026-11-30",
    nextWeekStart: null,
    practiceDays: [true, false, true, true, false, false, false],
    sessions: 4,
    completedSessions: 3,
    xp: 95,
    missionsCompleted: 2,
    newWords: Array.from({ length: 20 }, (_, index) => `new${index + 1}`),
    newWordCount: 22,
  },
  frequentErrors: [
    {
      from: "likes",
      to: "like",
      count: 3,
      explanation: 'Use "like" with "I".',
      lastSeenAt: "2026-12-09T10:00:00Z",
    },
    { from: "has", to: "have", count: 1, lastSeenAt: "2026-12-08T10:00:00Z" },
  ],
  latestBadges: [
    { code: "first-chat", title: "First Chat", awardedAt: "2026-12-10T08:00:00Z" },
    { code: "mission-complete", title: "Mission Complete", awardedAt: "2026-12-09T08:00:00Z" },
  ],
};
export const summary: SessionSummaryResponse = {
  session: { ...session, status: "abandoned", missionProgress: 67, xpEarned: 30 },
  practiceXp: 30,
  completionRewardXp: 0,
  practicedWords: ["dog", "cat"],
  badgesEarned: [],
  mission: {
    code: "animal-adventure",
    title: "Animal Adventure",
    icon: "🐾",
    completed: false,
    tip: "Usa «I like».",
    objectives: [
      { key: "name", label: "Nombra un animal", hint: "A lion!", met: true },
      { key: "like", label: "Di qué animal te gusta", hint: "I like cats.", met: true },
      { key: "other", label: "Nombra otro animal", hint: "An elephant!", met: false },
    ],
  },
};
export function turn(
  id: string,
  content: string,
  role: TurnResponse["role"] = "avatar",
): TurnResponse {
  return {
    id,
    role,
    content,
    inputMode: "text",
    correction: { needed: false },
    xpAwarded: 0,
    createdAt: "2026-12-10T08:00:00Z",
  };
}
