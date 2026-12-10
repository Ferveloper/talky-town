import type {
  AgeBand,
  LearningLevel,
  MissionCode,
  PracticeMode,
  TurnRole,
} from "@talkytown/shared";
import type { AiConversationResponse } from "./ai-response.schema";
export * from "./ai-response.schema";
export * from "./ai-response.parser";
export * from "./provider-errors";
export * from "./conversation-prompt";
export * from "./openai-compatible.transport";
export * from "./openai-compatible.provider";
export type ConversationMessage = { role: TurnRole; content: string };
export type ConversationRequest = {
  ageBand: AgeBand;
  learningLevel: LearningLevel;
  mode: PracticeMode;
  message: string;
  missionPrompt?: string;
  missionObjective?: string;
  /** Trusted catalogue data. `reaction` is set only when the server advanced progress. */
  missionContext?: { code: MissionCode; scenario: string; reaction?: string };
  avatar?: { name: string; personality: string };
  previousTurns?: ConversationMessage[];
};
export type AiProviderStatus = { available: boolean; providerId: string; detail?: string };
export interface AiProvider {
  id: string;
  name: string;
  checkStatus?(): Promise<AiProviderStatus>;
  generateConversationReply(input: ConversationRequest): Promise<AiConversationResponse>;
}
export class MockAiProvider implements AiProvider {
  id = "mock";
  name = "Mock Provider";
  async checkStatus(): Promise<AiProviderStatus> {
    return { available: true, providerId: this.id, detail: "Mock requires no API keys." };
  }
  async generateConversationReply(input: ConversationRequest): Promise<AiConversationResponse> {
    if (
      /\b(your phone number|my phone number|your address|my address|full name|school name)\b/i.test(
        input.message,
      )
    ) {
      return {
        reply: "Let's talk about something fun and safe.",
        newVocabulary: [],
        avatarEmotion: "encouraging",
        safety: { flagged: true, reason: "personal-data-request" },
      };
    }
    const needed = /\bI likes\b/i.test(input.message);
    const correction = needed
      ? {
          needed: true as const,
          original: input.message,
          corrected: input.message.replace(/\bI likes\b/i, "I like"),
          explanation: input.ageBand === "5-7" ? 'Say "I like".' : 'Use "like" with "I".',
        }
      : { needed: false as const };
    if (input.missionContext && input.missionPrompt) {
      // Guided missions: catalogue reaction (only when the server advanced progress)
      // followed by the next server prompt, or the completion closing at the end.
      const reaction = input.missionContext.reaction;
      return {
        reply: `${reaction ?? "Let's try again!"} ${input.missionPrompt}`,
        correction,
        newVocabulary: [],
        avatarEmotion: needed ? "thinking" : reaction ? "happy" : "encouraging",
        safety: { flagged: false },
      };
    }
    const prompt =
      input.missionPrompt ??
      (input.learningLevel === "hero" ? "Why do you like that topic?" : "What animal do you like?");
    return {
      reply: input.ageBand === "5-7" ? `Great job! ${prompt}` : `Nice practice! ${prompt}`,
      correction,
      newVocabulary: [],
      avatarEmotion: needed ? "thinking" : "encouraging",
      safety: { flagged: false },
    };
  }
}
export function createMockAiProvider(): AiProvider {
  return new MockAiProvider();
}
