import { Prisma } from "@prisma/client";

/** Prisma codes for a database that cannot be reached, refuses the login or has no free slot. */
const UNAVAILABLE_CODES = new Set([
  "P1000",
  "P1001",
  "P1002",
  "P1003",
  "P1008",
  "P1010",
  "P1011",
  "P1017",
  "P2024",
  "P2037",
]);
/** Raw queries always answer P2010: the adapter keeps the real reason in `meta`. */
const UNAVAILABLE_KINDS = new Set([
  "AuthenticationFailed",
  "ConnectionClosed",
  "DatabaseAccessDenied",
  "DatabaseDoesNotExist",
  "DatabaseNotReachable",
  "SocketTimeout",
  "TlsConnectionError",
  "TooManyConnections",
]);
/** PostgreSQL classes 08 (connection) and 57P (server shutting down or starting up). */
const UNAVAILABLE_SQLSTATE = /^(08...|57P0[1-5])$/;
/** `pg` and `pg-pool` report these as plain errors, without a code, and Prisma rethrows them. */
const UNAVAILABLE_DRIVER_MESSAGES = new Set([
  "timeout exceeded when trying to connect",
  "timeout expired",
  "Connection terminated",
  "Connection terminated unexpectedly",
  "Connection terminated due to connection timeout",
  "Client has encountered a connection error and is not queryable",
  "Client was closed and is not queryable",
  "The server does not support SSL connections",
  "There was an error establishing an SSL connection",
]);

type AdapterCause = { kind?: string; originalCode?: string };

function adapterCause(error: Prisma.PrismaClientKnownRequestError): AdapterCause {
  const adapterError = error.meta?.driverAdapterError as { cause?: AdapterCause } | undefined;
  return adapterError?.cause ?? {};
}

/** True when a query failed because the database could not serve it, not because of the query. */
export function isDatabaseUnavailable(error: unknown): boolean {
  if (error instanceof Prisma.PrismaClientInitializationError) return true;
  if (error instanceof Prisma.PrismaClientKnownRequestError) {
    const { kind, originalCode } = adapterCause(error);
    return (
      UNAVAILABLE_CODES.has(error.code) ||
      (kind !== undefined && UNAVAILABLE_KINDS.has(kind)) ||
      (originalCode !== undefined && UNAVAILABLE_SQLSTATE.test(originalCode)) ||
      // P2028 also covers an expired transaction, which is not an outage.
      (error.code === "P2028" && error.message.includes("Unable to start a transaction"))
    );
  }
  return error instanceof Error && UNAVAILABLE_DRIVER_MESSAGES.has(error.message);
}
