import { Injectable } from "@nestjs/common";
import type { FrequentErrorPattern, LearningReportResponse } from "@talkytown/shared";
import { PrismaService } from "../prisma/prisma.service";
import { ProfileOwnershipService } from "../child-profiles/profile-ownership.service";
import { ApplicationClock } from "../common/application-clock";
import { fail } from "../common/api-error";
import { SafetyService } from "../safety/safety.service";
import { acceptedPracticeEvents } from "../gamification/gamification-rules";
import { PRACTICE_TIMEZONE, practiceDay } from "../gamification/streak-rules";
import { genuineCorrection } from "../gamification/badge-rules";
import { aggregateCorrectionPatterns, type AggregatedPattern } from "./correction-pattern";
import { learningWeek } from "./learning-week";

export const FREQUENT_ERROR_WINDOW_DAYS = 30;
const MAX_FREQUENT_ERRORS = 3;
const MAX_NEW_WORDS = 20;
const MAX_LATEST_BADGES = 3;
@Injectable()
export class LearningReportService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly ownership: ProfileOwnershipService,
    private readonly clock: ApplicationClock,
    private readonly safety: SafetyService,
  ) {}
  async get(userId: string, childId: string, weekStart?: string): Promise<LearningReportResponse> {
    const asOf = this.clock.now();
    const report = await this.prisma.$transaction(
      async (db) => {
        await this.ownership.get(userId, childId, db);
        const range = learningWeek(weekStart, asOf);
        if (!range) fail(400, "INVALID_WEEK_START");
        const { from, to } = range;
        const inWeek = { gte: from, lt: to };
        const events = await db.xpEvent.findMany({
          where: { childProfileId: childId, createdAt: inWeek },
        });
        const sessions = await db.conversationSession.findMany({
          where: { childProfileId: childId, OR: [{ startedAt: inWeek }, { endedAt: inWeek }] },
          select: {
            mode: true,
            status: true,
            missionProgress: true,
            startedAt: true,
            endedAt: true,
          },
        });
        const words = await db.vocabularyItem.findMany({
          where: { childProfileId: childId, firstSeenAt: inWeek },
          orderBy: [{ normalizedTerm: "asc" }, { id: "asc" }],
        });
        const awards = await db.childBadge.findMany({
          where: { childProfileId: childId },
          include: { badge: true },
          orderBy: [{ awardedAt: "desc" }, { id: "desc" }],
          take: MAX_LATEST_BADGES,
        });
        const corrections = await db.conversationTurn.findMany({
          where: {
            role: "child",
            correctionNeeded: true,
            session: { childProfileId: childId },
            // No upper bound: turn timestamps may sit a few ms after the clock.
            createdAt: { gte: new Date(asOf.getTime() - FREQUENT_ERROR_WINDOW_DAYS * 86_400_000) },
          },
          select: {
            content: true,
            correctedContent: true,
            correctionExplanation: true,
            createdAt: true,
          },
        });
        const today = practiceDay(asOf);
        const practiceDays = Array.from({ length: 7 }, () => false);
        for (const event of acceptedPracticeEvents(events)) {
          const day = practiceDay(event.createdAt);
          // Same rule as the streak: accepted practice, never a future calendar day.
          if (day <= today) practiceDays[day - range.startDay] = true;
        }
        const within = (at: Date | null) => at !== null && at >= from && at < to;
        const completed = sessions.filter(
          (session) => session.status === "completed" && within(session.endedAt),
        );
        return {
          week: {
            weekStart: range.weekStart,
            from: from.toISOString(),
            to: to.toISOString(),
            timezone: PRACTICE_TIMEZONE,
            previousWeekStart: range.previousWeekStart,
            nextWeekStart: range.nextWeekStart,
            practiceDays,
            sessions: sessions.filter((session) => within(session.startedAt)).length,
            completedSessions: completed.length,
            xp: events.reduce((sum, event) => sum + event.amount, 0),
            missionsCompleted: completed.filter(
              (session) => session.mode === "guided-mission" && session.missionProgress === 100,
            ).length,
            newWords: words.slice(0, MAX_NEW_WORDS).map((word) => word.term),
            newWordCount: words.length,
          },
          patterns: aggregateCorrectionPatterns(
            corrections
              .filter((turn) => genuineCorrection(turn.content, turn.correctedContent))
              .map((turn) => ({
                original: turn.content,
                corrected: turn.correctedContent!,
                explanation: turn.correctionExplanation,
                at: turn.createdAt,
              })),
          ),
          latestBadges: awards.map((award) => ({
            code: award.badge.code,
            title: award.badge.title,
            awardedAt: award.awardedAt.toISOString(),
          })),
        };
      },
      { isolationLevel: "RepeatableRead" },
    );
    // Response boundary, after commit: unsafe fragments are omitted, never the whole report.
    const { patterns, ...rest } = report;
    return { ...rest, frequentErrors: this.screened(patterns) };
  }
  private screened(patterns: readonly AggregatedPattern[]): FrequentErrorPattern[] {
    const flagged = (text: string, source: "child-input" | "provider-output") =>
      this.safety.screen(text, { source }).flagged;
    return patterns
      .filter(
        (pattern) =>
          !flagged(pattern.from, "child-input") && !flagged(pattern.to, "provider-output"),
      )
      .slice(0, MAX_FREQUENT_ERRORS)
      .map(({ from, to, count, explanation, lastSeenAt }) => ({
        from,
        to,
        count,
        ...(explanation && !flagged(explanation, "provider-output") ? { explanation } : {}),
        lastSeenAt: lastSeenAt.toISOString(),
      }));
  }
}
