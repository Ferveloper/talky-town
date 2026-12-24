import { createPrismaClient } from "../src/prisma/prisma-client";

import { seedDemo } from "./seed-demo";

const prisma = createPrismaClient();

seedDemo(prisma)
  .then(() => console.log("TalkyTown demo seed complete."))
  .catch((error: unknown) => {
    console.error(error);
    process.exitCode = 1;
  })
  .finally(async () => {
    await prisma.$disconnect();
  });
