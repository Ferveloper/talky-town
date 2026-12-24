import {
  type ArgumentsHost,
  BadRequestException,
  NotFoundException,
  UnauthorizedException,
} from "@nestjs/common";
import { Prisma } from "@prisma/client";
import { describe, expect, it, vi } from "vitest";
import { ApiExceptionFilter } from "../src/common/api-exception.filter";
import { fail } from "../src/common/api-error";

function answer(error: unknown) {
  const json = vi.fn();
  const status = vi.fn(() => ({ json }));
  const host = { switchToHttp: () => ({ getResponse: () => ({ status }) }) };
  new ApiExceptionFilter().catch(error, host as unknown as ArgumentsHost);
  return [status.mock.calls[0]?.[0 as never], json.mock.calls[0]?.[0]];
}
const known = (code: string, message = "private table and constraint names", cause?: object) =>
  new Prisma.PrismaClientKnownRequestError(message, {
    code,
    clientVersion: "test",
    ...(cause && { meta: { driverAdapterError: { name: "DriverAdapterError", cause } } }),
  });
const thrown = (run: () => never) => {
  try {
    return run();
  } catch (error) {
    return error;
  }
};

describe("API error envelope", () => {
  it.each([
    ["P2002", 409, "RESOURCE_CONFLICT"],
    ["P2025", 404, "RESOURCE_NOT_FOUND"],
    ["P2034", 409, "CONCURRENT_UPDATE"],
    ["P1000", 503, "DATABASE_UNAVAILABLE"],
    ["P1001", 503, "DATABASE_UNAVAILABLE"],
    ["P1002", 503, "DATABASE_UNAVAILABLE"],
    ["P1003", 503, "DATABASE_UNAVAILABLE"],
    ["P1017", 503, "DATABASE_UNAVAILABLE"],
    ["P2024", 503, "DATABASE_UNAVAILABLE"],
    ["P2037", 503, "DATABASE_UNAVAILABLE"],
    // Anything without a rule stays a generic 500: the message never leaves the server.
    ["P2003", 500, "INTERNAL_ERROR"],
  ])("maps Prisma %s to %i %s without its message", (code, status, expected) => {
    expect(answer(known(code))).toEqual([status, { code: expected }]);
  });

  it("answers 503 when the client cannot initialize its connection", () => {
    const error = new Prisma.PrismaClientInitializationError("db:5432 user:secret", "test");
    expect(answer(error)).toEqual([503, { code: "DATABASE_UNAVAILABLE" }]);
  });

  it.each([
    ["an unreachable server", { kind: "DatabaseNotReachable" }],
    ["a server that is starting up", { kind: "postgres", originalCode: "57P03" }],
    ["a session closed by an administrator", { kind: "postgres", originalCode: "57P01" }],
    ["a broken connection", { kind: "postgres", originalCode: "08006" }],
  ])("answers 503 when a raw query meets %s", (_name, cause) => {
    expect(answer(known("P2010", "private host", cause))).toEqual([
      503,
      { code: "DATABASE_UNAVAILABLE" },
    ]);
  });

  it("keeps a wrong raw query as a generic 500", () => {
    const cause = { kind: "ColumnNotFound", originalCode: "42703" };
    expect(answer(known("P2010", "private column", cause))).toEqual([
      500,
      { code: "INTERNAL_ERROR" },
    ]);
  });

  it("tells a transaction that never started from one that expired", () => {
    const start = "Transaction API error: Unable to start a transaction in the given time.";
    expect(answer(known("P2028", start))).toEqual([503, { code: "DATABASE_UNAVAILABLE" }]);
    expect(answer(known("P2028", "Transaction already closed"))).toEqual([
      500,
      { code: "INTERNAL_ERROR" },
    ]);
  });

  it.each([
    "timeout exceeded when trying to connect",
    "Connection terminated due to connection timeout",
    "Connection terminated unexpectedly",
  ])("answers 503 for the plain driver error %s", (message) => {
    expect(answer(new Error(message))).toEqual([503, { code: "DATABASE_UNAVAILABLE" }]);
  });

  it("keeps controlled bodies and hides the framework's own wording", () => {
    expect(answer(thrown(() => fail(422, "PROVIDER_NOT_CONFIGURED")))).toEqual([
      422,
      { code: "PROVIDER_NOT_CONFIGURED" },
    ]);
    expect(answer(new UnauthorizedException("jwt expired"))).toEqual([
      401,
      { code: "UNAUTHORIZED" },
    ]);
    expect(answer(new NotFoundException("Cannot GET /x"))).toEqual([
      404,
      { code: "REQUEST_REJECTED" },
    ]);
    expect(answer(new BadRequestException("Unexpected token"))).toEqual([
      400,
      { code: "REQUEST_REJECTED" },
    ]);
  });

  it("never reveals an unexpected error", () => {
    expect(answer(new Error("private stack"))).toEqual([500, { code: "INTERNAL_ERROR" }]);
    expect(answer("private text")).toEqual([500, { code: "INTERNAL_ERROR" }]);
  });
});
