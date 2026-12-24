import type { PrismaConfig } from "prisma";

/**
 * Prisma CLI configuration. Paths are relative to this file. The type-only import keeps the file
 * loadable in the production image, which has no direct `prisma` dependency.
 * The CLI does not read `.env` files: the package scripts load them with dotenv-cli.
 */
export default {
  schema: "prisma/schema.prisma",
  migrations: { path: "prisma/migrations" },
  datasource: { url: process.env.DATABASE_URL },
} satisfies PrismaConfig;
