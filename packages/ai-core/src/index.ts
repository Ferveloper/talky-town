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
  apply: (text: string) => string;
  explanation: { young: string; older: string };
};
const words = (list: string) => new Set(list.split(" "));
/**
 * English words that take "an" and that children of 5–12 are likely to use. A short list
 * avoids touching Spanish ("voy a escuchar"), the letter "a" or consonant sounds ("a unicorn").
 */
const anWords = words(
  "apple apples apricot avocado ant ants animal animals alligator airplane apartment arm artist actor astronaut aunt amazing awesome angry egg eggs elephant elephants eagle ear ears easy emu engineer envelope eye eyes ice iguana igloo insect island idea interesting octopus orange oranges ostrich otter owl owls oven old onion uncle umbrella",
);
// Words that make the next "he/she/it like" a question, an infinitive or a dependent verb.
const auxiliaries = words(
  "do does did will would can could should shall may might must to make makes made let lets",
);
const clauseLinks = words("and but because so when if or then");
const previousWord = (before: string) =>
  /([A-Za-z'\u2019]+)[^A-Za-z'\u2019]*$/.exec(before)?.[1]?.toLowerCase();
/** Deterministic learning corrections of the Mock, applied in this order. */
const mockCorrectionRules: readonly MockCorrectionRule[] = [
  {
    apply: (text) =>
      text.replace(/\b(I) likes\b/gi, (_match, subject: string) => `${subject} like`),
    explanation: { young: 'Say "I like".', older: 'Use "like" with "I".' },
  },
  {
    apply: (text) => text.replace(/\b(I) has\b/gi, (_match, subject: string) => `${subject} have`),
    explanation: { young: 'Say "I have".', older: 'Use "have" with "I".' },
  },
  {
    apply: (text) =>
      text.replace(
        /\b(a)(\s+)([A-Za-z]+)\b/gi,
        (match, article: string, space: string, word: string) =>
          anWords.has(word.toLowerCase()) ? `${article}n${space}${word}` : match,
      ),
    explanation: { young: 'Say "an apple".', older: 'Use "an" before a vowel sound.' },
  },
  {
    apply: (text) =>
      text.replace(
        /\b(he|she|it) like\b/gi,
        (match, subject: string, offset: number, whole: string) => {
          const before = whole.slice(0, offset);
          const previous = previousWord(before);
          if (previous && (auxiliaries.has(previous) || /n['\u2019]t$/.test(previous)))
            return match;
          // "it" can be an object ("I like it like this"): correct it only at a clause start.
          const clauseStart = !previous || /[.!?;,:]\s*$/.test(before) || clauseLinks.has(previous);
          if (subject.toLowerCase() === "it" && !clauseStart) return match;
          return `${subject} likes`;
        },
      ),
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
    const next = rule.apply(corrected);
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
