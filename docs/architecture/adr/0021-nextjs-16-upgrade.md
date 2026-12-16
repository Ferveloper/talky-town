# ADR 0021 — Next.js 16 and the end of the navigation workaround

## Status

Accepted on 2026-12-16, after Phase 12. Amends decision 8 of [ADR 0020](0020-quality-gates.md) and the framework version in [ADR 0013](0013-frontend-bff-and-demo-session.md).

## Context

Next.js renders the App Router with its own React build, not with the `react` package of the app. The build inside Next 15.5 has a fault: when the data of a pending navigation becomes ready while React is rendering, `pingSuspendedRoot` neither restarts the render nor records the signal. The old page then stays for ever and the click looks ignored. Real users could hit it, and it made the required `Browser acceptance` check fail at random.

`NavigationWakeUp`, a component in the root layout started from `instrumentation-client.ts`, hid the fault with a few empty state updates after each navigation. The real fix is [react#36134](https://github.com/facebook/react/pull/36134). It is in Next 16.3 and later, and not in 15.5.31, the latest 15.5 release.

## Decision

1. **Move `apps/web` to Next.js 16.5** (`^16.5.2`). `react` and `react-dom` stay on 19.3.1, which is the latest release and matches the React 19.3 build inside Next 16.5. The minimum Node.js version is now 20.9.
2. **Remove the workaround**: `NavigationWakeUp`, `instrumentation-client.ts` and their tests. The installed Next was checked first: during a render, `pingSuspendedRoot` now runs `workInProgressRootPingedLanes |= pingedLanes`.
3. **Use Turbopack**, the new default of `next dev` and `next build`. `packages/shared/package.json` no longer declares `"type": "commonjs"`: the web app imports the TypeScript source of that package, and Turbopack rejects ES module syntax in a package marked as CommonJS. Node.js still loads its compiled `dist/` as CommonJS, because that is the default without the field. Do not add the field again.
4. **Do not track `next-env.d.ts`.** `next dev` and `next build` now write different contents in it. `pnpm typecheck` runs `next typegen` before `tsc`, so a clean checkout has the types it needs.
5. **Set the TypeScript options by hand.** Next does not edit a `tsconfig.json` that uses `extends`, so `jsx` is `react-jsx` and `include` has `.next/dev/types/**/*.ts`.
6. **Turn off `agentRules` and `experimental.agentUpgrade`.** By default `next dev` writes managed blocks for coding agents in `apps/web/AGENTS.md`, and the upgrade reminder can stop a command that an agent runs. The instructions of this project live in the root `AGENTS.md`, and Dependabot and `pnpm audit` already report vulnerable versions.

These breaking changes of Next 16 do not affect the app:

| Change                                                       | Why it does not apply                                       |
| ------------------------------------------------------------ | ----------------------------------------------------------- |
| Synchronous `cookies()`, `params` and `searchParams` removed | They are awaited since the move to Next 15                  |
| `next lint` and the `eslint` option removed                  | The repository runs the ESLint CLI with its own flat config |
| `eslint-config-next` needs flat config                       | It is not used; `eslint-plugin-react-hooks` stays on 5.x    |
| `middleware` renamed to `proxy`                              | There is no middleware; the BFF uses route handlers         |
| Custom `webpack` config stops the build                      | There is none                                               |
| New `next/image` defaults, `revalidateTag` profile, PPR, AMP | None of them is used                                        |
| `default.js` required in parallel routes                     | There are no parallel routes                                |

## Alternatives considered

- **Stay on Next 15 with the workaround.** Rejected: it keeps code whose only purpose is to hide a fault that is already fixed upstream.
- **Patch the React bundle inside Next 15 with `pnpm patch`.** Rejected: exact, but it must be redone on every update of Next.
- **Keep webpack with `next build --webpack`.** Rejected: it avoids one line in `packages/shared/package.json` and leaves the app on the bundler that is no longer the default.
- **Make the web app use the compiled `dist/` of `packages/shared`.** Rejected: changes in that package would need a rebuild to show in `next dev`.

## Consequences

- Without the workaround, 0 of 2,954 navigations got stuck in the stress run on OCI, in the five browser projects. The same journeys gave 36 of 564 on Next 15.5.
- That run does not prove the React fix by itself. With the old React branch put back in the built bundle, 0 of 1,172 got stuck too, because none of the 2,143 ready signals counted in 806 navigations arrived during a render. Next 16 no longer causes the condition in these journeys, and the fix covers it if it appears. The evidence of the fix is its code, checked in the installed package and in the production bundle.
- There is no change in product behavior, API contracts, Prisma schema or providers.
- Next 16 supports Chrome, Edge and Firefox 111 and later, and Safari 16.4 and later.
- `next build` no longer prints the size of each route.
- A later update of Next must keep the fix. If clicks stop navigating again, look at `pingSuspendedRoot` in the React build inside Next before the application code.
