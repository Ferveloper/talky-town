import { afterEach, describe, expect, it, vi } from "vitest";
import { createPrismaClient, prismaClientOptions } from "../src/prisma/prisma-client";
import { PrismaService } from "../src/prisma/prisma.service";

afterEach(() => vi.unstubAllEnvs());

describe("Prisma client factory", () => {
  it.each(["", "  "])("refuses the blank URL %j instead of trying localhost", (url) => {
    expect(() => prismaClientOptions(url)).toThrow("DATABASE_URL must be configured.");
  });

  it("reads DATABASE_URL when the client is created, not when the module loads", () => {
    vi.stubEnv("DATABASE_URL", undefined);
    expect(() => new PrismaService()).toThrow("DATABASE_URL must be configured.");
    vi.stubEnv("DATABASE_URL", "postgresql://user:password@127.0.0.1:1/none");
    expect(new PrismaService().user).toBeDefined();
  });

  it("answers a refused connection with P1001", async () => {
    const client = createPrismaClient("postgresql://user:password@127.0.0.1:1/none");
    try {
      await expect(client.user.count()).rejects.toMatchObject({ code: "P1001" });
    } finally {
      await client.$disconnect();
    }
  });
});
