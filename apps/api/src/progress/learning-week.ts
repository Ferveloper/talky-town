import { PRACTICE_TIMEZONE, practiceDay } from "../gamification/streak-rules";

const DAY_MS = 86_400_000;
const clockParts = new Intl.DateTimeFormat("en-CA", {
  timeZone: PRACTICE_TIMEZONE,
  hourCycle: "h23",
  year: "numeric",
  month: "2-digit",
  day: "2-digit",
  hour: "2-digit",
  minute: "2-digit",
  second: "2-digit",
});
/** Offset of the practice timezone at an instant, in milliseconds (UTC+1 → 3_600_000). */
function offsetAt(at: number): number {
  const parts = clockParts.formatToParts(new Date(at));
  const part = (name: string) => Number(parts.find((value) => value.type === name)!.value);
  const local = Date.UTC(
    part("year"),
    part("month") - 1,
    part("day"),
    part("hour"),
    part("minute"),
    part("second"),
  );
  return local - Math.floor(at / 1000) * 1000;
}
/** Instant of 00:00 in Europe/Madrid for a `practiceDay()` calendar label. */
export function practiceMidnight(day: number): Date {
  const label = day * DAY_MS;
  // Madrid changes time at 02:00/03:00, never at midnight, so two passes are exact.
  const guess = label - offsetAt(label);
  return new Date(label - offsetAt(guess));
}
export function formatPracticeDay(day: number): string {
  return new Date(day * DAY_MS).toISOString().slice(0, 10);
}
/** Calendar label of a YYYY-MM-DD date, or null when it is not a real date. */
export function parsePracticeDay(text: string): number | null {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(text)) return null;
  const day = Date.parse(`${text}T00:00:00Z`) / DAY_MS;
  return Number.isInteger(day) && formatPracticeDay(day) === text ? day : null;
}
const isoWeekday = (day: number) => (new Date(day * DAY_MS).getUTCDay() + 6) % 7;
export function mondayOf(day: number): number {
  return day - isoWeekday(day);
}
export type LearningWeekRange = {
  startDay: number;
  from: Date;
  to: Date;
  weekStart: string;
  previousWeekStart: string;
  nextWeekStart: string | null;
};
/**
 * Natural week (Monday to Sunday) in Europe/Madrid. Returns null when `weekStart` is not
 * a Monday or is after the current week; without it the current week is used.
 */
export function learningWeek(weekStart: string | undefined, asOf: Date): LearningWeekRange | null {
  const current = mondayOf(practiceDay(asOf));
  const startDay = weekStart === undefined ? current : parsePracticeDay(weekStart);
  if (startDay === null || isoWeekday(startDay) !== 0 || startDay > current) return null;
  return {
    startDay,
    from: practiceMidnight(startDay),
    to: practiceMidnight(startDay + 7),
    weekStart: formatPracticeDay(startDay),
    previousWeekStart: formatPracticeDay(startDay - 7),
    nextWeekStart: startDay === current ? null : formatPracticeDay(startDay + 7),
  };
}
