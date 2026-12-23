# ADR 0025 — Node.js 24, Vitest 5, NestJS 12 and Prisma 7

## Status

Accepted on 2026-12-23, for Phase 14. Amends the coverage measurement in [ADR 0020](0020-quality-gates.md) and the Node.js version of the images in [ADR 0024](0024-demo-container-deployment.md).

## Context

Dependabot groups each framework family since Phase 12 ([ADR 0020](0020-quality-gates.md)). Three of those groups stayed open with failing checks, because a major version needs changes in the code: Vitest 2 to 5, NestJS 10 to 12 and Prisma 6 to 7. Node.js 20 has reached its end of life and Vitest 5 no longer supports it.

The public demo runs this code behind a password ([ADR 0022](0022-demo-credentials-rate-limiting-and-production-defaults.md)), so the upgrade must keep its production defaults, and it must be possible to go back to the previous release on the same database.

## Decision

1. **Run on Node.js 24** in CI, in the images and in local development. `engines` accepts 22.12 and later: Vitest 5 asks for it, and it is the first version of that line that loads ES modules with `require()` without a flag, which NestJS 12 needs.
2. **Use Vitest 5 with an explicit Vite 8.** Vitest now asks for Vite as a peer dependency. The API keeps its own transform for decorator metadata. The V8 coverage provider now maps results through the syntax tree and counts code that it used to skip, so the same tests gave lower numbers. New tests closed the gap and every threshold stays as it was.
3. **Use NestJS 12 and keep the API in CommonJS.** The NestJS packages are ES modules only, and Node.js loads them with `require()`. HTTP runs on Express 5.
4. **Give test configuration to the public constructor of `ConfigService`.** The test helper used a private property name of `@nestjs/config`. That name is a symbol in version 12, so the values were ignored and 68 tests failed. The precedence that the application sees did not change: validated variables from the environment still win over the `.env` files. `config-precedence.spec.ts` starts the real `AppModule` to keep it so, because a change there could open the demo.
5. **Use Prisma 7.10 with the `prisma-client-js` generator.** It still works in version 7, so the imports of `@prisma/client` do not change. The range is `~7.10.1` for `prisma`, `@prisma/client` and `@prisma/adapter-pg`: `prisma` 8 is published, its client is not. Dependabot ignores that major until both exist.
6. **Create every client in one place**, `apps/api/src/prisma/prisma-client.ts`, with the `pg` driver adapter that Prisma 7 requires. It sets a connection timeout of 5 seconds, because `pg` has none, and refuses an empty `DATABASE_URL`, because `pg` would try `localhost`.
7. **Keep the Prisma CLI settings in `apps/api/prisma.config.ts`**: schema, migrations and URL. Prisma 7 does not read `.env` files, so the scripts keep loading them with `dotenv-cli`.
8. **Recognize an outage in `apps/api/src/common/database-error.ts`.** With an adapter, the same outage arrives as a Prisma code, as `P2010` with the reason in `meta` (raw queries), as `P2028` (a transaction that never started) or as a plain `pg` error without a code. All of them answer `503 DATABASE_UNAVAILABLE`. `database-errors.database-spec.ts` produces each one against PostgreSQL through a proxy that cuts, blocks or closes the connection.

There are no new migrations and the Prisma models are the same.

## Alternatives considered

- **Move the API to ES modules.** Rejected: it would touch every import, and `require()` of ES modules is stable in the supported Node.js versions.
- **Use the new `prisma-client` generator.** Rejected for now: it writes TypeScript into the source tree and changes the import in 26 files, with no benefit for this application.
- **Lower the coverage thresholds to the new measurement.** Rejected: the missing cases were real, such as the error envelope, the speech client and the BFF routes.
- **Wait for Prisma 8.** Rejected: it keeps the project on version 6 until a client with no release date appears.

## Consequences

- Some invalid requests get a more precise status from Express 5: a body over the limit answers 413 and an unknown charset 415, instead of 500. An array as login body and a `__proto__[...]` query parameter answer 400 instead of being ignored.
- A connection lost during a query, or closed by the server, answers 503. It answered 500 before.
- A request waits at most 5 seconds for a free database connection. The limit was 10 seconds with Prisma 6.
- That limit covers the connection, not the query. A query on an open connection to a server that stops replying still waits without a limit, as it did with Prisma 6.
- The API does not start without `DATABASE_URL`. Before, it started and failed on the first query.
- The adapter ignores the `schema` parameter of the URL. All the environments use `public`; another schema would need the `schema` option of the adapter.
- `pg` prints one deprecation warning when Prisma loads relations inside a transaction. It comes from Prisma, `pg` 8 queues those queries correctly, and the adapter requires `pg` 8.
- The client no longer has a native query engine. The Prisma CLI still has one for migrations, so the images keep OpenSSL.
- The API image grows from 486 MB to 607 MB, because the Prisma 7 CLI, which `pnpm deploy` installs as a peer dependency of the client, is larger.
- The override of `body-parser` is gone, because Express 5 brings a fixed version. `mysql2`, a dependency of the Prisma CLI that this project does not use, has an override to a version without known vulnerabilities.

**Rollback.** Deploy the tag `v0.12-deployment` again, as described in [the deployment guide](../../deployment.md#rollback). The database needs no change, because this upgrade adds no migrations.
