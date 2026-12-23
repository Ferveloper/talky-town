import { PrismaPg } from "@prisma/adapter-pg";
import { PrismaClient } from "@prisma/client";

/** The `pg` driver waits forever by default. Covers the connection and the wait for a free one. */
export const DATABASE_CONNECTION_TIMEOUT_MS = 5_000;

/** Options shared by every client. Without a URL `pg` would silently try localhost. */
export function prismaClientOptions(connectionString = process.env.DATABASE_URL) {
  if (!connectionString?.trim()) throw new Error("DATABASE_URL must be configured.");
  return {
    adapter: new PrismaPg({
      connectionString,
      connectionTimeoutMillis: DATABASE_CONNECTION_TIMEOUT_MS,
    }),
  };
}

export function createPrismaClient(connectionString?: string) {
  return new PrismaClient(prismaClientOptions(connectionString));
}
