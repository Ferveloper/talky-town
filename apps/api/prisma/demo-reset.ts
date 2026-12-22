import type { PrismaClient } from "@prisma/client";
import { seedDemo } from "./seed-demo";

/**
 * Wipes everything the shared demo adult owns, then re-runs the idempotent demo seed. The adult
 * row itself, avatars, missions and the badge catalogue are kept (the seed refreshes them).
 */
export async function resetDemo(prisma: PrismaClient) {
  const email = process.env.DEMO_USER_EMAIL ?? "demo@talkytown.local";
  const removed = await prisma.$transaction(
    async (db) => {
      const adult = await db.user.findUnique({ where: { email } });
      if (!adult) return { profiles: 0, sessions: 0 };
      const profiles = await db.childProfile.findMany({
        where: { userId: adult.id },
        select: { id: true },
      });
      const profileIds = profiles.map((profile) => profile.id);
      const sessions = await db.conversationSession.findMany({
        where: { childProfileId: { in: profileIds } },
        select: { id: true },
      });
      const sessionIds = sessions.map((session) => session.id);
      await db.safetyEvent.deleteMany({
        where: { OR: [{ childProfileId: { in: profileIds } }, { sessionId: { in: sessionIds } }] },
      });
      await db.conversationTurn.deleteMany({ where: { sessionId: { in: sessionIds } } });
      await db.xpEvent.deleteMany({ where: { childProfileId: { in: profileIds } } });
      await db.childBadge.deleteMany({ where: { childProfileId: { in: profileIds } } });
      await db.vocabularyItem.deleteMany({ where: { childProfileId: { in: profileIds } } });
      await db.conversationSession.deleteMany({ where: { id: { in: sessionIds } } });
      await db.aiProviderConfig.deleteMany({ where: { userId: adult.id } });
      await db.childProfile.deleteMany({ where: { userId: adult.id } });
      return { profiles: profileIds.length, sessions: sessionIds.length };
    },
    { timeout: 30_000 },
  );
  await seedDemo(prisma);
  return removed;
}

export function assertResetConfirmed(env: NodeJS.ProcessEnv = process.env) {
  if (env.DEMO_RESET_CONFIRM !== "yes")
    throw new Error("Refusing to reset the demo data. Set DEMO_RESET_CONFIRM=yes to confirm.");
}
