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
type MockCorrectionRule = {
  pattern: RegExp;
  replace: (match: string, ...groups: string[]) => string;
  explanation: { young: string; older: string };
};
// Spanish words that may follow the preposition "a" in a mixed-language message.
const spanishAfterA = new Set(
  "ir el ella ellos ellas otro otra otros otras ese esa eso este esta esto un una usted ustedes aquel aquella".split(
    " ",
  ),
);
// Vowel letters with a consonant sound take "a": a unicorn, a useful, a one.
const consonantSound = /^(uni|use|usu|eu|one|once)/i;
/** Deterministic learning corrections of the Mock, applied in this order. */
const mockCorrectionRules: readonly MockCorrectionRule[] = [
  {
    pattern: /\b(I) likes\b/gi,
    replace: (_match, subject) => `${subject} like`,
    explanation: { young: 'Say "I like".', older: 'Use "like" with "I".' },
  },
  {
    pattern: /\b(I) has\b/gi,
    replace: (_match, subject) => `${subject} have`,
    explanation: { young: 'Say "I have".', older: 'Use "have" with "I".' },
  },
  {
    pattern: /\b(a)(\s+)([a-z]+)/gi,
    replace: (match, article, space, word) =>
      /^[aeiou]/i.test(word) && !consonantSound.test(word) && !spanishAfterA.has(word.toLowerCase())
        ? `${article}n${space}${word}`
        : match,
    explanation: { young: 'Say "an apple".', older: 'Use "an" before a vowel sound.' },
  },
  {
    pattern: /\b(he|she|it) like\b/gi,
    replace: (_match, subject) => `${subject} likes`,
    explanation: { young: 'Say "she likes".', older: 'Use "likes" with he, she and it.' },
  },
];
/**
 * Applies every matching rule to the corrected text. The explanation comes from the first
 * rule (in list order) that changed something; `original` is always the exact message.
 */
export function mockCorrection(
  message: string,
  ageBand: AgeBand,
): NonNullable<AiConversationResponse["correction"]> {
  let corrected = message;
  let explanation: string | undefined;
  for (const rule of mockCorrectionRules) {
    const next = corrected.replace(rule.pattern, rule.replace);
    if (next !== corrected && explanation === undefined)
      explanation = ageBand === "5-7" ? rule.explanation.young : rule.explanation.older;
    corrected = next;
  }
  return explanation === undefined
    ? { needed: false }
    : { needed: true, original: message, corrected, explanation };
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
    const correction = mockCorrection(input.message, input.ageBand);
    const needed = correction.needed;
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
