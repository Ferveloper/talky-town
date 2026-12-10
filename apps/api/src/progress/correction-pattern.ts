import { learningWords } from "../gamification/vocabulary-rules";

const MAX_PATTERN_WORDS = 4;
export type CorrectionPattern = { from: string; to: string };
/**
 * Reduce a correction to the words that differ ("I likes cats" → "likes" / "like"). When
 * one side is empty, one neighbouring word is added on both sides. Spans longer than
 * four words return null so that a full sentence is never reported.
 */
export function correctionPattern(original: string, corrected: string): CorrectionPattern | null {
  const before = learningWords(original);
  const after = learningWords(corrected);
  let start = 0;
  while (start < before.length && start < after.length && before[start] === after[start]) start++;
  let end = 0;
  while (
    end < before.length - start &&
    end < after.length - start &&
    before[before.length - 1 - end] === after[after.length - 1 - end]
  )
    end++;
  let fromStart = start;
  let fromEnd = before.length - end;
  let toStart = start;
  let toEnd = after.length - end;
  if (fromStart === fromEnd && toStart === toEnd) return null;
  if (fromStart === fromEnd || toStart === toEnd) {
    if (start > 0) {
      fromStart--;
      toStart--;
    }
    if (end > 0) {
      fromEnd++;
      toEnd++;
    }
  }
  const from = before.slice(fromStart, fromEnd);
  const to = after.slice(toStart, toEnd);
  if (!from.length || !to.length) return null;
  if (from.length > MAX_PATTERN_WORDS || to.length > MAX_PATTERN_WORDS) return null;
  return { from: from.join(" "), to: to.join(" ") };
}
export type CorrectionEvidence = {
  original: string;
  corrected: string;
  explanation: string | null;
  at: Date;
};
export type AggregatedPattern = CorrectionPattern & {
  count: number;
  explanation?: string;
  lastSeenAt: Date;
};
/** Group by pattern; most frequent first, then most recent. Unbounded: callers screen and cut. */
export function aggregateCorrectionPatterns(
  corrections: readonly CorrectionEvidence[],
): AggregatedPattern[] {
  const groups = new Map<string, AggregatedPattern & { explainedAt?: Date }>();
  for (const correction of corrections) {
    const pattern = correctionPattern(correction.original, correction.corrected);
    if (!pattern) continue;
    const key = `${pattern.from}\u0000${pattern.to}`;
    const group = groups.get(key) ?? { ...pattern, count: 0, lastSeenAt: correction.at };
    group.count++;
    if (correction.at > group.lastSeenAt) group.lastSeenAt = correction.at;
    const explanation = correction.explanation?.trim();
    if (explanation && (!group.explainedAt || correction.at > group.explainedAt)) {
      group.explanation = explanation;
      group.explainedAt = correction.at;
    }
    groups.set(key, group);
  }
  return [...groups.values()]
    .map(({ explainedAt: _explainedAt, ...group }) => group)
    .sort(
      (a, b) =>
        b.count - a.count ||
        b.lastSeenAt.getTime() - a.lastSeenAt.getTime() ||
        a.from.localeCompare(b.from) ||
        a.to.localeCompare(b.to),
    );
}
