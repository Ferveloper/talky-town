/** One-minute windows. Limits are per client (see `trust proxy` in configure-app.ts). */
export const RATE_LIMIT_WINDOW_MS = 60_000;

export const RATE_LIMIT_DEFAULTS = {
  /** Every route not listed below. */
  global: 240,
  /** POST /auth/demo: brute-force guard for the shared demo credentials. */
  login: 5,
  /** POST /conversations/sessions/:id/messages: each turn can reach a (paid) AI provider. */
  turns: 30,
} as const;

export type RateLimitName = keyof typeof RATE_LIMIT_DEFAULTS;

export const RATE_LIMIT_ENV: Record<RateLimitName, string> = {
  global: "RATE_LIMIT_GLOBAL_PER_MINUTE",
  login: "RATE_LIMIT_LOGIN_PER_MINUTE",
  turns: "RATE_LIMIT_TURNS_PER_MINUTE",
};

/** Resolved on every request so a limit change needs no rebuild; validated at startup. */
export function rateLimit(name: RateLimitName, env: NodeJS.ProcessEnv = process.env): number {
  const raw = env[RATE_LIMIT_ENV[name]];
  if (raw === undefined || raw.trim() === "") return RATE_LIMIT_DEFAULTS[name];
  const value = Number(raw);
  return Number.isInteger(value) && value > 0 ? value : RATE_LIMIT_DEFAULTS[name];
}
