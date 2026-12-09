import type { MissionCode } from "@talkytown/shared";
import { animals, learningText, practicedTerms } from "../gamification/vocabulary-rules";
import { notFirstNamePattern } from "../safety/introduction-words";
/**
 * Deterministic objective predicates only. Every mission text (prompts, reactions,
 * labels) lives in the shared `missionCatalog`, indexed by the same objective order.
 */
export type MissionPredicate = (text: string, history: string[]) => boolean;
const has = (text: string, terms: string[]) =>
  terms.some((term) => ` ${learningText(text)} `.includes(` ${term} `));
const animalTerms = (text: string) => practicedTerms(text).filter((term) => animals.includes(term));
const preference = (text: string) =>
  has(text, ["like", "likes", "love", "loves", "favorite", "favourite"]);
// Meet a New Friend suggests "Animals, games or sports?"; a few common hobbies also count.
const interests = [
  ...animals,
  "animal",
  "animals",
  "game",
  "games",
  "sport",
  "sports",
  "ice cream",
  "space",
  "music",
  "football",
  "soccer",
  "book",
  "books",
  "reading",
  "drawing",
  "dancing",
  "swimming",
];
// learningText turns "I'm" into "i m". A first name, not a state ("I'm fine"), must follow.
const introductionPattern = new RegExp(
  `(^| )(my name is [a-z]+|(i m|i am) (?!${notFirstNamePattern})[a-z]+)`,
);
const introduction = (text: string) => introductionPattern.test(learningText(text));
export const missionRules: Record<
  MissionCode,
  readonly [MissionPredicate, MissionPredicate, MissionPredicate]
> = {
  "meet-a-new-friend": [
    (text) => has(text, ["hello", "hi", "hey"]),
    (text) => introduction(text),
    (text) => preference(text) && has(text, interests),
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
    (text) => has(text, ["rocket", "spaceship", "space ship", "spacecraft", "shuttle", "fly"]),
  ],
};
