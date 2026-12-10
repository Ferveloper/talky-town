import { Injectable } from "@nestjs/common";
import type { PracticeMode, SessionListResponse, SessionStatus } from "@talkytown/shared";
import { PrismaService } from "../prisma/prisma.service";
import { ProfileOwnershipService } from "../child-profiles/profile-ownership.service";
import { fail } from "../common/api-error";
import type { ListSessionsQueryDto } from "./dto/list-sessions-query.dto";
/** Adult session history: metadata only, never turn text. */
@Injectable()
export class SessionHistoryService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly ownership: ProfileOwnershipService,
  ) {}
  list(userId: string, childId: string, query: ListSessionsQueryDto): Promise<SessionListResponse> {
    return this.prisma.$transaction(
      async (db) => {
        await this.ownership.get(userId, childId, db);
        if (query.cursor) {
          const cursor = await db.conversationSession.findFirst({
            where: { id: query.cursor, childProfileId: childId },
            select: { id: true },
          });
          if (!cursor) fail(400, "INVALID_CURSOR");
        }
        const sessions = await db.conversationSession.findMany({
          where: { childProfileId: childId },
          include: { mission: { select: { code: true } } },
          orderBy: [{ startedAt: "desc" }, { id: "desc" }],
          take: query.limit + 1,
          ...(query.cursor ? { cursor: { id: query.cursor }, skip: 1 } : {}),
        });
        const page = sessions.slice(0, query.limit);
        return {
          items: page.map((session) => ({
            id: session.id,
            mode: session.mode as PracticeMode,
            missionCode: session.mission?.code ?? null,
            status: session.status as SessionStatus,
            missionProgress: session.missionProgress,
            xpEarned: session.xpEarned,
            startedAt: session.startedAt.toISOString(),
            endedAt: session.endedAt?.toISOString() ?? null,
          })),
          nextCursor: sessions.length > query.limit ? page.at(-1)!.id : null,
        };
      },
      { isolationLevel: "RepeatableRead" },
    );
  }
}
