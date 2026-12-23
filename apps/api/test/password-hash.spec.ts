import { randomBytes, scryptSync } from "node:crypto";
import { describe, expect, it } from "vitest";
import {
  hashPassword,
  isValidPasswordHash,
  parseHash,
  SCRYPT_KEY_BYTES,
  SCRYPT_SALT_BYTES,
  verifyPassword,
} from "../src/auth/password-hash";

describe("scrypt password hash format", () => {
  it("round-trips scrypt$N$r$p$saltBase64$hashBase64 with the documented parameters", async () => {
    const stored = await hashPassword("correct horse battery staple");
    const [scheme, n, r, p, salt, hash] = stored.split("$");
    expect([scheme, n, r, p]).toEqual(["scrypt", "16384", "8", "1"]);
    expect(Buffer.from(salt!, "base64")).toHaveLength(SCRYPT_SALT_BYTES);
    expect(Buffer.from(hash!, "base64")).toHaveLength(SCRYPT_KEY_BYTES);
    expect(isValidPasswordHash(stored)).toBe(true);
    await expect(verifyPassword("correct horse battery staple", stored)).resolves.toBe(true);
    await expect(verifyPassword("correct horse battery stapl", stored)).resolves.toBe(false);
    await expect(verifyPassword("", stored)).resolves.toBe(false);
  });

  it("salts every hash", async () => {
    expect(await hashPassword("same")).not.toBe(await hashPassword("same"));
  });

  it("verifies a hash written by another implementation of the same format", async () => {
    // What deploy/demo/hash-password.mjs produces: plain node:crypto scrypt with the same parameters.
    const salt = randomBytes(16);
    const key = scryptSync("¡Hola, TalkyTown!", salt, 64, { N: 16384, r: 8, p: 1 });
    const stored = `scrypt$16384$8$1$${salt.toString("base64")}$${key.toString("base64")}`;
    await expect(verifyPassword("¡Hola, TalkyTown!", stored)).resolves.toBe(true);
    await expect(verifyPassword("hola, talkytown", stored)).resolves.toBe(false);
  });

  it("honours the cost parameters stored in the hash", async () => {
    const salt = randomBytes(16);
    const key = scryptSync("pw", salt, 32, { N: 2048, r: 8, p: 2 });
    const stored = `scrypt$2048$8$2$${salt.toString("base64")}$${key.toString("base64")}`;
    await expect(verifyPassword("pw", stored)).resolves.toBe(true);
  });

  it.each([
    undefined,
    null,
    42,
    "",
    "plain-password",
    "bcrypt$16384$8$1$c2FsdHNhbHRzYWx0$aGFzaGhhc2hoYXNoaGFzaA==",
    "scrypt$16384$8$1$c2FsdHNhbHRzYWx0",
    "scrypt$16384$8$1$c2FsdHNhbHRzYWx0$aGFzaGhhc2hoYXNoaGFzaA==$extra",
    "scrypt$16385$8$1$c2FsdHNhbHRzYWx0$aGFzaGhhc2hoYXNoaGFzaA==",
    "scrypt$1073741824$8$1$c2FsdHNhbHRzYWx0$aGFzaGhhc2hoYXNoaGFzaA==",
    "scrypt$16384$0$1$c2FsdHNhbHRzYWx0$aGFzaGhhc2hoYXNoaGFzaA==",
    "scrypt$16384$8$99$c2FsdHNhbHRzYWx0$aGFzaGhhc2hoYXNoaGFzaA==",
    "scrypt$16384$8$1$not base64!$aGFzaGhhc2hoYXNoaGFzaA==",
    "scrypt$16384$8$1$c2FsdA==$aGFzaGhhc2hoYXNoaGFzaA==",
    "scrypt$16384$8$1$c2FsdHNhbHRzYWx0$c2hvcnQ=",
  ])("rejects a malformed hash (%j) and never matches it", async (stored) => {
    expect(isValidPasswordHash(stored)).toBe(false);
    expect(parseHash(stored)).toBeUndefined();
    await expect(verifyPassword("anything", stored)).resolves.toBe(false);
  });
});
