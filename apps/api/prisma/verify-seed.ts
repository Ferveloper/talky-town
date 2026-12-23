import { createPrismaClient } from "../src/prisma/prisma-client";

import { verifyDemoData } from "./seed-verification";

const prisma = createPrismaClient();

verifyDemoData(prisma)
  .then((report) => console.log(JSON.stringify(report, null, 2)))
  .catch((error: unknown) => {
    console.error(error);
    process.exitCode = 1;
  })
  .finally(async () => {
    await prisma.$disconnect();
  });
