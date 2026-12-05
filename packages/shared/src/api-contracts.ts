import type {
  AgeBand,
  AiProviderType,
  LearningLevel,
  MissionSummary,
  VocabularyItemSummary,
} from "./index";
import type { SessionResponse } from "./conversation-contracts";
import type { MissionObjectiveView } from "./missions";
export type AdultIdentity = { id: string; displayAlias: string; role: "adult" };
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
