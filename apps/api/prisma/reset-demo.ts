import { createPrismaClient } from "../src/prisma/prisma-client";
import { assertResetConfirmed, resetDemo } from "./demo-reset";

try {
  assertResetConfirmed();
} catch (error) {
  console.error(error instanceof Error ? error.message : "Demo reset refused.");
  process.exit(1);
}

const prisma = createPrismaClient();
resetDemo(prisma)
  .then((removed) =>
    console.log(
      `TalkyTown demo reset complete (${removed.profiles} profiles and ${removed.sessions} sessions removed, seed restored).`,
    ),
  )
  .catch(() => {
    console.error("Demo reset failed; the transaction was rolled back. Check DATABASE_URL.");
    process.exitCode = 1;
  })
  .finally(() => prisma.$disconnect());
