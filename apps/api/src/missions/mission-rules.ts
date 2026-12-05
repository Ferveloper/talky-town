import type { MissionCode } from "@talkytown/shared";
import { animals, learningText, practicedTerms } from "../gamification/vocabulary-rules";
/**
 * Deterministic objective predicates only. Every mission text (prompts, reactions,
 * labels) lives in the shared `missionCatalog`, indexed by the same objective order.
 */
export type MissionPredicate = (text: string, history: string[]) => boolean;
const has = (text: string, terms: string[]) =>
  terms.some((term) => ` ${learningText(text)} `.includes(` ${term} `));
const animalTerms = (text: string) => practicedTerms(text).filter((term) => animals.includes(term));
const preference = (text: string) => has(text, ["like", "likes", "favorite", "favourite"]);
// learningText turns "I'm" into "i m". A first name must follow the introduction.
const introduction = (text: string) => /(^| )(my name is|i m|i am) [a-z]+/.test(learningText(text));
export const missionRules: Record<
  MissionCode,
  readonly [MissionPredicate, MissionPredicate, MissionPredicate]
> = {
  "meet-a-new-friend": [
    (text) => has(text, ["hello", "hi", "hey"]),
    (text) => introduction(text),
    (text) =>
      preference(text) && has(text, [...animals, "ice cream", "space", "games", "sport", "sports"]),
  ],
  "animal-adventure": [
    (text) => animalTerms(text).length > 0,
    (text) => preference(text) && animalTerms(text).length > 0,
    (text, history) => {
      const first = history.map(animalTerms).find((terms) => terms.length > 0)?.[0];
      return Boolean(first && animalTerms(text).some((term) => term !== first));
    },
  ],
  "ice-cream-shop": [
    (text) =>
      has(text, ["ice cream", "cone"]) &&
      has(text, ["want", "can i have", "would like", "i d like", "please"]),
    (text) => has(text, ["vanilla", "chocolate", "strawberry"]),
    (text) => has(text, ["thank you", "thanks"]),
  ],
  "space-explorer": [
    (text) => has(text, ["star", "moon"]),
    (text) => has(text, ["red"]),
    (text) => has(text, ["rocket", "fly"]),
  ],
};
