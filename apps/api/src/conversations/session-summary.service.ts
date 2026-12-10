import { Injectable } from "@nestjs/common";
import {
  findMissionDefinition,
  objectiveIndex,
  type SessionSummaryResponse,
} from "@talkytown/shared";
import { PrismaService } from "../prisma/prisma.service";
import { sessionResponse } from "../common/response-mappers";
import { practicedTerms } from "../gamification/vocabulary-rules";
import { ConversationStoreService } from "./conversation-store.service";
const completionReasons = new Set(["mission-completed", "free-talk-completed"]);
// Seed fixtures share one provenance across sessions; their awards also need the session window.
const sharedFixtureSource = "demo";
/**
 * Rebuilds the end-of-session summary from persisted facts only: XP ledger, accepted
 * child turns, badge awards and mission progress. Never returns free turn text.
 */
@Injectable()
export class SessionSummaryService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly store: ConversationStoreService,
  ) {}
  async summary(userId: string, sessionId: string): Promise<SessionSummaryResponse> {
    // Same ownership boundary as the other session routes: another adult gets 404.
    const session = await this.store.read(userId, sessionId);
    const practiceXp = session.xpEvents
      .filter((event) => event.reason === "practice-turn")
      .reduce((sum, event) => sum + event.amount, 0);
    const completionRewardXp = session.xpEvents
      .filter((event) => completionReasons.has(event.reason))
      .reduce((sum, event) => sum + event.amount, 0);
    // Child turns are persisted only for accepted operations; blocked input has none.
    const practicedWords = [
      ...new Set(
        session.turns
          .filter((turn) => turn.role === "child")
          .flatMap((turn) => practicedTerms(turn.content)),
      ),
    ];
    const ledger = await this.prisma.xpEvent.findMany({
      where: { sessionId, childProfileId: session.childProfileId },
      select: { source: true },
    });
    const sources = [...new Set(ledger.flatMap((event) => (event.source ? [event.source] : [])))];
    const end = session.endedAt ?? new Date(8.64e15);
    const awards = sources.length
      ? await this.prisma.childBadge.findMany({
          where: { childProfileId: session.childProfileId, source: { in: sources } },
          include: { badge: true },
          orderBy: [{ awardedAt: "asc" }, { badgeId: "asc" }],
        })
      : [];
    const badgesEarned = awards
      .filter(
        (award) =>
          award.source !== sharedFixtureSource ||
          (award.awardedAt >= session.startedAt && award.awardedAt <= end),
      )
      .map((award) => ({
        code: award.badge.code,
        title: award.badge.title,
        description: award.badge.description,
        icon: award.badge.icon,
        awardedAt: award.awardedAt.toISOString(),
      }));
    const definition = session.mission ? findMissionDefinition(session.mission.code) : undefined;
    const met = objectiveIndex(session.missionProgress);
    return {
      session: sessionResponse(session),
      practiceXp,
      completionRewardXp,
      practicedWords,
      badgesEarned,
      mission:
        session.mission && definition
          ? {
              code: definition.code,
              title: session.mission.title,
              icon: definition.icon,
              completed: session.missionProgress === 100,
              tip: definition.tip,
              objectives: definition.objectives.map(({ key, label, hint }, index) => ({
                key,
                label,
                hint,
                met: index < met,
              })),
            }
          : null,
    };
  }
}
