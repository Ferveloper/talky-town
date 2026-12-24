import { expect, it } from "vitest";
import { loadRuntimePolicy, parseRuntimePolicy } from "../src/config/ai-runtime-policy";
import { validateApiConfig } from "../src/config/api-config";
it("loads an explicit non-secret policy with no cloud credential destinations by default", () => {
  const policy = loadRuntimePolicy();
  expect(policy.cloudOrigins).toEqual([]);
  expect(policy.localHosts.map((entry) => entry.host)).toContain("localhost");
  expect(() => parseRuntimePolicy({ ...policy, localTimeoutMs: -1 })).toThrow(
    "Invalid AI runtime policy.",
  );
  expect(() =>
    parseRuntimePolicy({ ...policy, cloudOrigins: ["http://untrusted.test"] }),
  ).toThrow();
  expect(() => parseRuntimePolicy({ ...policy, apiKey: "secret" })).toThrow();
});
it("rejects invalid credential configuration without including the secret", () => {
  expect(() =>
    validateApiConfig({ JWT_SECRET: "x".repeat(32), AI_CLOUD_API_KEY: "private\r\nvalue" }),
  ).toThrow("Invalid AI credential configuration.");
});

const validPolicy = () => ({
  cloudOrigins: ["https://api.example.test"],
  localHosts: [{ host: "LocalHost", ports: [11434], addresses: ["127.0.0.1/32"] }],
  cloudTimeoutMs: 1000,
  localTimeoutMs: 1000,
  responseMaxBytes: 1024,
});
it("normalizes the host names of a valid policy", () => {
  expect(parseRuntimePolicy(validPolicy()).localHosts[0]?.host).toBe("localhost");
});
const rejectedPolicies: [string, unknown][] = [
  ["a list instead of an object", []],
  ["no value", null],
  ["origins that are not a list", { ...validPolicy(), cloudOrigins: "https://api.example.test" }],
  ["a blank origin", { ...validPolicy(), cloudOrigins: [" "] }],
  ["an origin with a path", { ...validPolicy(), cloudOrigins: ["https://api.example.test/v1"] }],
  ["hosts that are not a list", { ...validPolicy(), localHosts: {} }],
  ...(
    [
      ["an unknown host key", { token: "x" }],
      ["a host with a port inside", { host: "localhost/v1" }],
      ["no ports", { ports: [] }],
      ["a port out of range", { ports: [70000] }],
      ["no addresses", { addresses: [] }],
      ["an address that is not a CIDR", { addresses: ["127.0.0.1"] }],
    ] as const
  ).map(([name, change]): [string, unknown] => [
    name,
    { ...validPolicy(), localHosts: [{ ...validPolicy().localHosts[0], ...change }] },
  ]),
  ["a fractional timeout", { ...validPolicy(), cloudTimeoutMs: 1.5 }],
  ["a response limit above the maximum", { ...validPolicy(), responseMaxBytes: 2_000_000 }],
];
it.each(rejectedPolicies)("rejects a policy with %s", (_name, policy) => {
  expect(() => parseRuntimePolicy(policy)).toThrow("Invalid AI runtime policy.");
});
it.each([
  [{ ENABLE_SAFETY_GUARDRAILS: "false" }, "Safety guardrails are mandatory."],
  [{ STORE_RAW_AUDIO: "true" }, "Raw audio storage is unsupported."],
  [{ API_PORT: "0" }, "Invalid API_PORT."],
  [{ API_PORT: "http" }, "Invalid API_PORT."],
  [{ DEMO_AUTH_ENABLED: "yes" }, "DEMO_AUTH_ENABLED must be true or false."],
  [{ JWT_SECRET: "short" }, "JWT_SECRET must be explicitly configured"],
])("refuses to start with %j", (change, message) => {
  expect(() => validateApiConfig({ JWT_SECRET: "x".repeat(32), ...change })).toThrow(message);
});
