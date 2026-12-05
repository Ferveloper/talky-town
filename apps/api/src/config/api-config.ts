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
  return { ...config, API_PORT: port, DEMO_AUTH_ENABLED: config.DEMO_AUTH_ENABLED ?? "true" };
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
