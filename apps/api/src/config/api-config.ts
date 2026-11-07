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

/** Optional Phase 9 Level 2 sidecar. Empty URL keeps server voices disabled. */
function validateSpeechConfig(config: Record<string, unknown>) {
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
  const token = config.SPEECH_SERVICE_TOKEN;
  if (typeof token !== "string" || token.trim().length < 32 || /[\r\n]/.test(token))
    throw new Error("SPEECH_SERVICE_TOKEN must have at least 32 characters.");
  const timeout = Number(config.SPEECH_TIMEOUT_MS ?? 50_000);
  if (!Number.isInteger(timeout) || timeout < 1000 || timeout > 300_000)
    throw new Error("Invalid SPEECH_TIMEOUT_MS.");
  config.SPEECH_TIMEOUT_MS = timeout;
}
