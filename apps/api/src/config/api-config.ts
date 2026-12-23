import { isValidPasswordHash } from "../auth/password-hash";
import { RATE_LIMIT_ENV } from "./rate-limits";

/** Swagger UI and the OpenAPI JSON: on outside production, off in production unless requested. */
export function apiDocsEnabled(value: unknown, nodeEnv: unknown): boolean {
  if (value === "true") return true;
  if (value === "false") return false;
  return nodeEnv !== "production";
}

const blank = (value: unknown) => value === undefined || String(value).trim() === "";

export function validateApiConfig(config: Record<string, unknown>): Record<string, unknown> {
  const secret = config.JWT_SECRET;
  for (const key of ["AI_CLOUD_API_KEY", "AI_LOCAL_API_KEY"]) {
    if (
      config[key] !== undefined &&
      (typeof config[key] !== "string" ||
        /[\r\n]/.test(String(config[key])) ||
        String(config[key]).trim().length > 4096)
    )
      throw new Error("Invalid AI credential configuration.");
  }
  if (typeof secret !== "string" || secret.trim().length < 32) {
    throw new Error("JWT_SECRET must be explicitly configured with at least 32 characters.");
  }
  if (config.ENABLE_SAFETY_GUARDRAILS === "false")
    throw new Error("Safety guardrails are mandatory.");
  if (config.STORE_RAW_AUDIO === "true") throw new Error("Raw audio storage is unsupported.");
  validateSpeechConfig(config);
  const port = Number(config.API_PORT ?? 3001);
  if (!Number.isInteger(port) || port < 1 || port > 65535) throw new Error("Invalid API_PORT.");
  if (
    config.DEMO_AUTH_ENABLED !== undefined &&
    !["true", "false"].includes(String(config.DEMO_AUTH_ENABLED))
  ) {
    throw new Error("DEMO_AUTH_ENABLED must be true or false.");
  }
  validateDemoAuthConfig(config);
  validateOperationsConfig(config);
  return {
    ...config,
    API_PORT: port,
    DEMO_AUTH_ENABLED: config.DEMO_AUTH_ENABLED ?? "true",
    DEMO_AUTH_MODE: blank(config.DEMO_AUTH_MODE) ? "open" : config.DEMO_AUTH_MODE,
    API_DOCS_ENABLED: String(apiDocsEnabled(config.API_DOCS_ENABLED, config.NODE_ENV)),
  };
}

/**
 * DEMO_AUTH_MODE=open keeps the passwordless shared demo (ADR 0013). password requires the demo
 * credentials (ADR 0022). Production never starts open by accident.
 */
function validateDemoAuthConfig(config: Record<string, unknown>) {
  const mode = blank(config.DEMO_AUTH_MODE) ? "open" : config.DEMO_AUTH_MODE;
  if (mode !== "open" && mode !== "password")
    throw new Error("DEMO_AUTH_MODE must be open or password.");
  const allow = config.DEMO_AUTH_ALLOW_OPEN_IN_PRODUCTION;
  if (!blank(allow) && !["true", "false"].includes(String(allow)))
    throw new Error("DEMO_AUTH_ALLOW_OPEN_IN_PRODUCTION must be true or false.");
  if (mode === "password" && !isValidPasswordHash(config.DEMO_PASSWORD_HASH))
    throw new Error(
      "DEMO_AUTH_MODE=password requires DEMO_PASSWORD_HASH in the scrypt$N$r$p$salt$hash format.",
    );
  if (
    mode === "open" &&
    config.NODE_ENV === "production" &&
    (config.DEMO_AUTH_MODE !== "open" || allow !== "true")
  )
    throw new Error(
      "Production requires DEMO_AUTH_MODE=password. Open demo login in production is unsafe and needs DEMO_AUTH_MODE=open plus DEMO_AUTH_ALLOW_OPEN_IN_PRODUCTION=true.",
    );
}

function validateOperationsConfig(config: Record<string, unknown>) {
  const docs = config.API_DOCS_ENABLED;
  if (!blank(docs) && !["true", "false"].includes(String(docs)))
    throw new Error("API_DOCS_ENABLED must be true or false.");
  for (const key of Object.values(RATE_LIMIT_ENV)) {
    const value = config[key];
    if (!blank(value) && !/^[1-9]\d{0,8}$/.test(String(value).trim()))
      throw new Error(`${key} must be a positive integer.`);
  }
}

/**
 * Default API → sidecar deadline. Timeouts must nest so each outer layer still sees the inner
 * layer's controlled error: sidecar 55 s (queue 10 s + synthesis 45 s) < API 60 s <
 * web PREPARE_MS 70 s < BFF operation timeout 150 s.
 */
export const DEFAULT_SPEECH_TIMEOUT_MS = 60_000;

/** Optional Phase 9 Level 2 sidecar. Empty URL keeps server voices disabled. */
function validateSpeechConfig(config: Record<string, unknown>) {
  // An empty variable (`SPEECH_TIMEOUT_MS=`) means "use the default", never 0.
  if (config.SPEECH_TIMEOUT_MS === undefined || String(config.SPEECH_TIMEOUT_MS).trim() === "")
    config.SPEECH_TIMEOUT_MS = DEFAULT_SPEECH_TIMEOUT_MS;
  const url = config.SPEECH_SERVICE_URL;
  if (url === undefined || url === "") {
    delete config.SPEECH_SERVICE_URL;
    return;
  }
  let parsed: URL;
  try {
    parsed = new URL(String(url));
  } catch {
    throw new Error("SPEECH_SERVICE_URL must be an http(s) URL.");
  }
  if (!["http:", "https:"].includes(parsed.protocol) || parsed.username || parsed.password)
    throw new Error("SPEECH_SERVICE_URL must be an http(s) URL without credentials.");
  // A path prefix is supported (paths are joined relative to it); query or hash are not.
  if (parsed.search || parsed.hash || /[?#]/.test(String(url)))
    throw new Error("SPEECH_SERVICE_URL must not contain a query or hash.");
  const token = config.SPEECH_SERVICE_TOKEN;
  if (typeof token !== "string" || token.trim().length < 32 || /[\r\n]/.test(token))
    throw new Error("SPEECH_SERVICE_TOKEN must have at least 32 characters.");
  const timeout = Number(config.SPEECH_TIMEOUT_MS);
  if (!Number.isInteger(timeout) || timeout < 1000 || timeout > 300_000)
    throw new Error("Invalid SPEECH_TIMEOUT_MS.");
  config.SPEECH_TIMEOUT_MS = timeout;
}
