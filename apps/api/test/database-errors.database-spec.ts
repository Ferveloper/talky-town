import { connect, createServer, type AddressInfo, type Server, type Socket } from "node:net";
import { type ArgumentsHost } from "@nestjs/common";
import type { PrismaClient } from "@prisma/client";
import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, it, vi } from "vitest";
import { ApiExceptionFilter } from "../src/common/api-exception.filter";
import { createPrismaClient, DATABASE_CONNECTION_TIMEOUT_MS } from "../src/prisma/prisma-client";

/**
 * Real errors of the client, its adapter and the `pg` driver against PostgreSQL. A TCP proxy in
 * front of the database plays the outages, so the shared server never stops.
 */
const EMAIL = "database-errors@talkytown.local";
const OTHER = "database-errors-other@talkytown.local";
const RETRY = [503, { code: "DATABASE_UNAVAILABLE" }];
const pause = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms));

let direct: PrismaClient;
let client: PrismaClient;
let proxy: Server;
let proxyUrl: string;
let network: "up" | "silent" | "closing" = "up";
const sockets = new Set<Socket>();
const cut = () => sockets.forEach((socket) => socket.destroy());

function urlWith(change: (url: URL) => void) {
  const url = new URL(process.env.DATABASE_URL ?? "");
  change(url);
  return url.href;
}

/** What the API answers for whatever the operation throws. */
async function answer(operation: Promise<unknown>) {
  const error = await operation.then(
    () => {
      throw new Error("The operation was expected to fail.");
    },
    (reason: unknown) => reason,
  );
  const json = vi.fn();
  const status = vi.fn((_code: number) => ({ json }));
  const host = { switchToHttp: () => ({ getResponse: () => ({ status }) }) };
  new ApiExceptionFilter().catch(error, host as unknown as ArgumentsHost);
  return [status.mock.calls[0]?.[0], json.mock.calls[0]?.[0]];
}

const user = (email = EMAIL) => ({ data: { email, displayAlias: "Errors" } });
const rename = (db: Pick<PrismaClient, "user">, email: string, displayAlias: string) =>
  db.user.update({ where: { email }, data: { displayAlias } });
const clean = () => direct.user.deleteMany({ where: { email: { in: [EMAIL, OTHER] } } });

beforeAll(async () => {
  const target = new URL(process.env.DATABASE_URL ?? "");
  proxy = createServer((socket) => {
    sockets.add(socket);
    socket.on("error", () => undefined).on("close", () => sockets.delete(socket));
    if (network === "silent") return;
    if (network === "closing") return void socket.destroy();
    const upstream = connect(Number(target.port || 5432), target.hostname);
    upstream.on("error", () => socket.destroy()).on("close", () => socket.destroy());
    socket.on("close", () => upstream.destroy());
    socket.pipe(upstream).pipe(socket);
  });
  await new Promise<void>((resolve) => proxy.listen(0, "127.0.0.1", resolve));
  proxyUrl = urlWith((url) => {
    url.hostname = "127.0.0.1";
    url.port = String((proxy.address() as AddressInfo).port);
  });
  direct = createPrismaClient();
});
beforeEach(async () => {
  network = "up";
  client = createPrismaClient(proxyUrl);
  await clean();
});
afterEach(async () => {
  cut();
  await client.$disconnect();
});
afterAll(async () => {
  await clean();
  await direct.$disconnect();
  await new Promise((resolve) => proxy.close(resolve));
});

describe("database outages answer 503", () => {
  it("refuses connections", async () => {
    const down = createPrismaClient(
      urlWith((url) => {
        url.hostname = "127.0.0.1";
        url.port = "1";
      }),
    );
    try {
      expect(await answer(down.user.count())).toEqual(RETRY);
      expect(await answer(down.$queryRaw`SELECT 1`)).toEqual(RETRY);
      expect(await answer(down.$transaction((db) => db.user.count()))).toEqual(RETRY);
    } finally {
      await down.$disconnect();
    }
  });

  it("accepts the connection but never replies", async () => {
    network = "silent";
    const started = Date.now();
    const [query, transaction] = await Promise.all([
      answer(client.user.count()),
      answer(client.$transaction((db) => db.user.count())),
    ]);
    expect([query, transaction]).toEqual([RETRY, RETRY]);
    expect(Date.now() - started).toBeLessThan(DATABASE_CONNECTION_TIMEOUT_MS + 2_000);
  });

  it("closes the connection while it opens", async () => {
    network = "closing";
    expect(await answer(client.user.count())).toEqual(RETRY);
  });

  it("drops the connection during a query and recovers on the next one", async () => {
    const running = answer(client.$queryRaw`SELECT pg_sleep(5)::text`);
    await pause(500);
    cut();
    expect(await running).toEqual(RETRY);
    await expect(client.user.count()).resolves.toBeGreaterThanOrEqual(0);
  });

  it("drops the connection inside a transaction and rolls it back", async () => {
    await direct.user.create(user());
    const running = answer(
      client.$transaction(async (db) => {
        await rename(db, EMAIL, "Lost");
        cut();
        await pause(100);
        await rename(db, EMAIL, "Lost again");
      }),
    );
    expect(await running).toEqual(RETRY);
    expect(await direct.user.findUnique({ where: { email: EMAIL } })).toMatchObject({
      displayAlias: "Errors",
    });
  });

  it("ends the session from the server", async () => {
    const running = answer(client.$queryRaw`SELECT pg_sleep(5)::text AS database_errors_probe`);
    await pause(500);
    await direct.$queryRaw`
      SELECT pg_terminate_backend(pid)::text FROM pg_stat_activity
      WHERE datname = current_database() AND pid <> pg_backend_pid()
        AND query LIKE 'SELECT pg_sleep(5)::text AS database_errors_probe%'`;
    expect(await running).toEqual(RETRY);
  });

  it("rejects the credentials or the database name", async () => {
    const urls = [
      urlWith((url) => (url.password = "wrong")),
      urlWith((url) => (url.pathname = "/talkytown_missing_database")),
    ];
    for (const url of urls) {
      const rejected = createPrismaClient(url);
      expect(await answer(rejected.user.count())).toEqual(RETRY);
      await rejected.$disconnect();
    }
  });
});

describe("data errors keep their own answers", () => {
  it("maps a duplicate to 409 and a missing row to 404", async () => {
    await direct.user.create(user());
    expect(await answer(direct.user.create(user()))).toEqual([409, { code: "RESOURCE_CONFLICT" }]);
    expect(await answer(rename(direct, OTHER, "Nobody"))).toEqual([
      404,
      { code: "RESOURCE_NOT_FOUND" },
    ]);
  });

  it("maps a repeatable-read write conflict to 409", async () => {
    await direct.user.create(user());
    const conflict = direct.$transaction(
      async (db) => {
        await db.user.findUnique({ where: { email: EMAIL } });
        await rename(client, EMAIL, "First");
        await rename(db, EMAIL, "Second");
      },
      { isolationLevel: "RepeatableRead" },
    );
    expect(await answer(conflict)).toEqual([409, { code: "CONCURRENT_UPDATE" }]);
  });

  it("maps a deadlock to 409", async () => {
    await direct.user.createMany({ data: [user().data, user(OTHER).data] });
    const cross = (first: string, second: string) =>
      direct.$transaction(async (db) => {
        await rename(db, first, "Locked");
        await pause(300);
        await rename(db, second, "Locked");
      });
    const results = await Promise.allSettled([cross(EMAIL, OTHER), cross(OTHER, EMAIL)]);
    const failed = results.filter((result) => result.status === "rejected");
    expect(failed).toHaveLength(1);
    expect(await answer(Promise.reject(failed[0]?.reason))).toEqual([
      409,
      { code: "CONCURRENT_UPDATE" },
    ]);
  });

  it("keeps an expired transaction as a generic 500 and rolls it back", async () => {
    await direct.user.create(user());
    const expired = direct.$transaction(
      async (db) => {
        await rename(db, EMAIL, "Too late");
        await pause(500);
        await db.user.count();
      },
      { timeout: 200 },
    );
    expect(await answer(expired)).toEqual([500, { code: "INTERNAL_ERROR" }]);
    expect(await direct.user.findUnique({ where: { email: EMAIL } })).toMatchObject({
      displayAlias: "Errors",
    });
  });

  it("makes FOR SHARE wait for the writer that holds the row", async () => {
    const { id } = await direct.user.create(user());
    const order: string[] = [];
    const writer = direct.$transaction(async (db) => {
      await db.$queryRaw`SELECT "id" FROM "User" WHERE "id" = ${id} FOR UPDATE`;
      await pause(400);
      order.push("writer");
    });
    await pause(100);
    await client.$transaction(async (db) => {
      await db.$queryRaw`SELECT "id" FROM "User" WHERE "id" = ${id} FOR SHARE`;
      order.push("reader");
    });
    await writer;
    expect(order).toEqual(["writer", "reader"]);
  });
});
