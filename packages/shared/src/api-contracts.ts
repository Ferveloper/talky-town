import type {
  AgeBand,
  AiProviderType,
  LearningLevel,
  MissionSummary,
  PracticeMode,
  VocabularyItemSummary,
} from "./index";
import type { SessionResponse, SessionStatus } from "./conversation-contracts";
import type { MissionObjectiveView } from "./missions";
export type AdultIdentity = { id: string; displayAlias: string; role: "adult" };
/** `open` keeps the passwordless demo; `password` asks for the shared demo credentials. */
export type DemoAuthMode = "open" | "password";
export type DemoAuthModeResponse = { mode: DemoAuthMode };
export type DemoLoginRequest = { email?: string; password?: string };
export type DemoLoginResponse = {
  accessToken: string;
  tokenType: "Bearer";
  expiresIn: number;
  user: AdultIdentity;
};
export type CreateChildProfileRequest = {
  alias: string;
  age: number;
  nativeLanguage: "es";
  targetLanguage: "en";
  learningLevel: LearningLevel;
  avatarCode: string;
};
export type ChildProfileResponse = {
  id: string;
  alias: string;
  age: number;
  ageBand: AgeBand;
  nativeLanguage: string;
  targetLanguage: string;
  learningLevel: LearningLevel;
  avatarCode: string | null;
  xpTotal: number;
  gamificationLevel: number;
  streakDays: number;
};
export type MissionResponse = MissionSummary & {
  id: string;
  icon: string;
  difficulty: 1 | 2 | 3;
  objectives: MissionObjectiveView[];
};
export type ProgressResponse = {
  childProfileId: string;
  learningLevel: LearningLevel;
  streakDays: number;
  xpTotal: number;
  gamificationLevel: number;
  levelProgress: { xpIntoLevel: number; xpToNextLevel: number; xpPerLevel: 50 };
  practiceTimezone: "Europe/Madrid";
  badgeCatalog: {
    code: string;
    title: string;
    description: string;
    icon: string;
    unlocked: boolean;
    awardedAt: string | null;
  }[];
  completedSessions: number;
  completedMissionCount: number;
  completedMissionCodes: string[];
  badges: { code: string; title: string; awardedAt: string }[];
  vocabulary: VocabularyItemSummary[];
  lastPracticedAt: string | null;
  recentSessions: SessionResponse[];
};
export type SetActiveProviderRequest = { providerType: AiProviderType };
export type ApiErrorResponse = {
  code: string;
  fields?: { field: string; rules: string[] }[];
  activeSessionCount?: number;
};
/** Adult-facing badge award, the same shape as `ProgressResponse["badges"]`. */
export type BadgeAward = ProgressResponse["badges"][number];
/**
 * Natural week (Monday to Sunday) in the practice timezone. `from` is inclusive and
 * `to` is exclusive (the next Monday at 00:00 in Europe/Madrid), both as ISO instants.
 */
export type LearningReportWeek = {
  /** Monday of the week as a calendar date (YYYY-MM-DD) in Europe/Madrid. */
  weekStart: string;
  from: string;
  to: string;
  timezone: "Europe/Madrid";
  previousWeekStart: string;
  /** Null while the requested week is the current one. */
  nextWeekStart: string | null;
  /** Seven entries, Monday to Sunday, using the streak's accepted-practice rule. */
  practiceDays: boolean[];
  sessions: number;
  completedSessions: number;
  xp: number;
  missionsCompleted: number;
  /** At most 20 terms first seen in the week, in alphabetical order. */
  newWords: string[];
  newWordCount: number;
};
/**
 * Aggregated correction pattern ("likes" to "like"). It is a short fragment, never the
 * child's full sentence, and it is screened at the response boundary.
 */
export type FrequentErrorPattern = {
  from: string;
  to: string;
  count: number;
  explanation?: string;
  lastSeenAt: string;
};
/** Educational weekly summary for the adult; it contains no conversation text. */
export type LearningReportResponse = {
  week: LearningReportWeek;
  /** At most 3 patterns from the last 30 days, independent of the requested week. */
  frequentErrors: FrequentErrorPattern[];
  /** At most 3 awards, most recent first. */
  latestBadges: BadgeAward[];
};
/** Session metadata for the adult's history list; it never contains turn text. */
export type SessionListItem = {
  id: string;
  mode: PracticeMode;
  missionCode: string | null;
  status: SessionStatus;
  missionProgress: number;
  xpEarned: number;
  startedAt: string;
  endedAt: string | null;
};
export type SessionListResponse = { items: SessionListItem[]; nextCursor: string | null };
