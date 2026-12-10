const MAX_PATTERN_WORDS = 4;
export type CorrectionPattern = { from: string; to: string };
type Token = { text: string; key: string };
/**
 * Words split on whitespace with leading and trailing punctuation removed. Inner
 * apostrophes stay ("don't", "I'm"); comparison uses a lower-case NFKC key with
 * typographic apostrophes folded, and the text is kept as written.
 */
function correctionTokens(text: string): Token[] {
  return text
    .normalize("NFKC")
    .split(/\s+/u)
    .map((word) => word.replace(/^[^\p{L}\p{N}]+|[^\p{L}\p{N}]+$/gu, ""))
    .filter(Boolean)
    .map((word) => ({
      text: word,
      key: word.toLowerCase().replace(/[\u2018\u2019\u02bc]/gu, "'"),
    }));
}
type PatternSpan = { from: Token[]; to: Token[] };
function patternSpan(original: string, corrected: string): PatternSpan | null {
  const before = correctionTokens(original);
  const after = correctionTokens(corrected);
  const same = (left: Token | undefined, right: Token | undefined) => left?.key === right?.key;
  let start = 0;
  while (start < before.length && start < after.length && same(before[start], after[start]))
    start++;
  let end = 0;
  while (
    end < before.length - start &&
    end < after.length - start &&
    same(before[before.length - 1 - end], after[after.length - 1 - end])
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
  return { from, to };
}
const joinText = (tokens: Token[]) => tokens.map((token) => token.text).join(" ");
const joinKey = (tokens: Token[]) => tokens.map((token) => token.key).join(" ");
/**
 * Reduce a correction to the words that differ ("I likes cats" → "likes" / "like"), as
 * written. When one side is empty, one neighbouring word is added on both sides. Spans
 * longer than four words return null so that a full sentence is never reported.
 */
export function correctionPattern(original: string, corrected: string): CorrectionPattern | null {
  const span = patternSpan(original, corrected);
  return span && { from: joinText(span.from), to: joinText(span.to) };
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
    const span = patternSpan(correction.original, correction.corrected);
    if (!span) continue;
    // Group case-insensitively; show the fragment as written in the most recent correction.
    const key = `${joinKey(span.from)}\u0000${joinKey(span.to)}`;
    const pattern = { from: joinText(span.from), to: joinText(span.to) };
    const group = groups.get(key) ?? { ...pattern, count: 0, lastSeenAt: correction.at };
    group.count++;
    if (correction.at >= group.lastSeenAt)
      Object.assign(group, pattern, { lastSeenAt: correction.at });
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
