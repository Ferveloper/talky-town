# ADR 0020 — Quality gates (Phase 12)

## Status

Accepted for Phase 12. Product decisions of the project owner on 2026-12-11. Extends the CI introduced in Phase 2. Decision 8 is amended by [ADR 0021](0021-nextjs-16-upgrade.md): the web app now runs Next.js 16. Decision 3 gained the `nestjs`, `vitest` and `prisma` Dependabot groups on 2026-12-19. [ADR 0025](0025-node-24-vitest-5-nestjs-12-prisma-7.md) changes how coverage is measured (Vitest 5, same thresholds) and makes Dependabot ignore Prisma 8.

## Context

By Phase 11 the project has about 923 unit, HTTP and component tests, 160 PostgreSQL tests and 116 browser runs in five viewports, run by GitHub Actions. Three things were missing to make the quality visible and hard to lose:

- no coverage measurement, so a regression in untested code was invisible;
- no automated check of dependencies or code security, in a public repository;
- `develop` accepted direct pushes and a failing CI did not block anything.

The ESLint setup also had no React or accessibility rules, although the child and adult screens are the product.

## Decision

1. **Coverage with baseline thresholds.** Use `@vitest/coverage-v8` (same major as Vitest) in `apps/api`, `apps/web`, `packages/shared` and `packages/ai-core`. Each package sets thresholds for lines, branches, functions and statements equal to the measured baseline rounded down to an integer. Thresholds are recalculated once at the end of the Phase 12 test work packages and only raised afterwards (ratchet). `pnpm test:coverage` replaces `pnpm test` in CI, uploads the `coverage-report` artifact and writes a table to the job summary. `test:db` and Python have no coverage.
2. **Required checks on `develop`.** Branch protection on `develop` requires a pull request and these checks: `Validate`, `Speech sidecar (Python 3.12)`, `Browser acceptance (Node 20 / Linux)` and CodeQL. No approving review is required, because the project has a single author. `enforce_admins` is off, so the owner can bypass in an emergency. Force pushes and branch deletion stay blocked. The protection is applied after the Phase 12 merge, with the owner's confirmation.
3. **Dependabot.** `.github/dependabot.yml` watches `npm` (root), `uv` (`apps/speech`) and `github-actions`. Updates are weekly, grouped, target `develop` and have a limit of open pull requests. In `npm`, the `nestjs` (`@nestjs/*`), `vitest` (`vitest`, `@vitest/*`) and `prisma` (`prisma`, `@prisma/*`) groups take every update type, so a major upgrade of a framework family arrives as one pull request. `npm-minor-patch` lists these families in `exclude-patterns`: Dependabot does not pick the first matching group but the one it considers most specific, and a group with `update-types` wins over a group with only `patterns`. Added on 2026-12-19, after a lone `@nestjs/testing` 12 and a lone Vitest 5 failed CI because their sibling packages stayed on the old major.
4. **CodeQL.** `.github/workflows/codeql.yml` analyses `javascript-typescript` and `python`, on pull requests and pushes to `develop` and once a week, with `security-events: write`.
5. **Dependency audit.** CI runs `pnpm audit --prod --audit-level=high`. A finding is fixed by updating the dependency. If no fix exists, an `--ignore` entry is allowed only with a written justification in the workflow or in the Phase 12 report.
6. **ESLint for the web app.** Add `eslint-plugin-react-hooks` and `eslint-plugin-jsx-a11y` (recommended configs) for `apps/web/**/*.{ts,tsx}`. Findings are fixed in code. A disabled rule needs a comment explaining why.
7. **Least-privilege CI.** `permissions: contents: read`, `concurrency` that cancels superseded runs of the same pull request and `timeout-minutes` on every job.
8. **Framework upgrade to clear the audit.** The first audit found high advisories in Next.js 14 and in transitive packages. The web app moves to Next.js 15.5 and React 19, the version Next 15 renders the App Router with, so unit tests run the same React as production. Next 15 makes `cookies()` and route `params` asynchronous; pages, route handlers and the BFF `handler` await them. Transitive fixes without a direct upgrade use root `pnpm.overrides`. `eslint-plugin-react-hooks` stays on 5.x: version 7 adds React Compiler rules that would force a restructuring outside this phase. This amends [ADR 0013](0013-frontend-bff-and-demo-session.md), which kept Next.js 14 and React 18.

## Alternatives considered

- **Report only, no thresholds.** Rejected: a number nobody enforces does not protect against regressions.
- **High fixed targets (for example 80%).** Rejected: the project would need many low-value tests to reach them, or the gate would be red from day one. Baseline thresholds with a ratchet are honest and enforceable.
- **Third-party coverage service (Codecov, Coveralls).** Rejected: extra account and token for little gain; the job summary and artifact are enough for review.
- **Required approving reviews.** Rejected: a single author cannot approve their own pull request, so the rule would force constant bypass.
- **Strict protection with `enforce_admins`.** Rejected for now for the same reason; revisit if the team grows.
- **Renovate instead of Dependabot.** Rejected: Dependabot is built into GitHub and needs no extra app.
- **Snyk or other audit services.** Rejected: `pnpm audit` and Dependabot alerts cover the need without a new account.
- **Python coverage (`pytest-cov`) and `test:db` coverage.** Deferred: out of scope for Phase 12.

## Consequences

- A pull request that lowers coverage below a threshold fails `Validate`. Raising thresholds is a deliberate, reviewed change.
- The first `pnpm audit` run found existing issues; fixing them is part of the phase and led to the Next.js 15 and React 19 upgrade.
- A new high advisory can make `Validate` fail on a pull request that did not touch dependencies, and the required check then blocks the merge. The response is to upgrade the dependency in its own pull request (often the Dependabot one) or, if no fix exists, to add a justified ignore; an administrator bypass is the last resort.
- Dependabot opens up to a bounded number of weekly pull requests that the owner must review. CI runs on each one.
- CodeQL adds a required check and can report false positives; dismissals need a reason in the alert.
- Fixing `jsx-a11y` findings can change markup in a few components. The browser suite and axe checks guard against regressions.
- Branch protection is a repository setting, not a file in git. Its state is verified with `gh api` and recorded in the Phase 12 report.
- Coverage proves that code ran, not that it is correct. The roadmap matrix in the [testing strategy](../../development/testing-strategy.md) is the evidence of meaningful coverage.
