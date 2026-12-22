// Prints the scrypt hash of the password read from stdin: scrypt$N$r$p$saltBase64$hashBase64.
// The password never travels through argv or the environment. The API verifies this format
// (apps/api/src/auth/password-hash.ts) and normalizes the password to NFKC before hashing, as here.
import { randomBytes, scryptSync } from "node:crypto";

const N = 16384;
const r = 8;
const p = 1;
const SALT_BYTES = 16;
const KEY_BYTES = 64;

const chunks = [];
for await (const chunk of process.stdin) chunks.push(chunk);
// Strip exactly one trailing line break (from `echo` or a terminal), nothing else.
const password = Buffer.concat(chunks)
  .toString("utf8")
  .replace(/\r?\n$/, "");

if (password.length === 0) {
  console.error("hash-password: empty password");
  process.exit(1);
}

const salt = randomBytes(SALT_BYTES);
const hash = scryptSync(password.normalize("NFKC"), salt, KEY_BYTES, { N, r, p });
console.log(`scrypt$${N}$${r}$${p}$${salt.toString("base64")}$${hash.toString("base64")}`);
