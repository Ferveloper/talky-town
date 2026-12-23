import { randomBytes, scrypt, timingSafeEqual, type ScryptOptions } from "node:crypto";

/**
 * Demo password hashes use the portable format `scrypt$N$r$p$saltBase64$hashBase64`.
 * `deploy/demo/hash-password.mjs` writes the same format with the same parameters.
 */
export const SCRYPT_PARAMS = { N: 16384, r: 8, p: 1 } as const;
export const SCRYPT_SALT_BYTES = 16;
export const SCRYPT_KEY_BYTES = 64;

type ParsedHash = { N: number; r: number; p: number; salt: Buffer; hash: Buffer };

const BASE64 = /^[A-Za-z0-9+/]+={0,2}$/;

function derive(password: string, salt: Buffer, keyLength: number, options: ScryptOptions) {
  return new Promise<Buffer>((resolve, reject) => {
    scrypt(password.normalize("NFKC"), salt, keyLength, options, (error, key) =>
      error ? reject(error) : resolve(key),
    );
  });
}

function scryptOptions(N: number, r: number, p: number): ScryptOptions {
  // maxmem leaves room for the bounded parameters accepted by parseHash.
  return { N, r, p, maxmem: 128 * N * r * 2 + 1024 * 1024 };
}

/** Returns the parsed hash, or undefined when the text is not a well-formed, bounded scrypt hash. */
export function parseHash(stored: unknown): ParsedHash | undefined {
  if (typeof stored !== "string") return undefined;
  const parts = stored.split("$");
  if (parts.length !== 6 || parts[0] !== "scrypt") return undefined;
  const [, n, r, p, salt, hash] = parts as [string, string, string, string, string, string];
  if (![n, r, p].every((value) => /^[1-9]\d{0,6}$/.test(value))) return undefined;
  const parsed = { N: Number(n), r: Number(r), p: Number(p) };
  // N must be a power of two; bounds keep a hostile value from exhausting memory or CPU.
  if (parsed.N < 1024 || parsed.N > 65536 || (parsed.N & (parsed.N - 1)) !== 0) return undefined;
  if (parsed.r < 1 || parsed.r > 16 || parsed.p < 1 || parsed.p > 4) return undefined;
  if (!BASE64.test(salt) || !BASE64.test(hash)) return undefined;
  const saltBytes = Buffer.from(salt, "base64");
  const hashBytes = Buffer.from(hash, "base64");
  if (saltBytes.length < 8 || saltBytes.length > 64) return undefined;
  if (hashBytes.length < 16 || hashBytes.length > 128) return undefined;
  return { ...parsed, salt: saltBytes, hash: hashBytes };
}

export function isValidPasswordHash(stored: unknown): stored is string {
  return parseHash(stored) !== undefined;
}

export async function hashPassword(password: string): Promise<string> {
  const salt = randomBytes(SCRYPT_SALT_BYTES);
  const { N, r, p } = SCRYPT_PARAMS;
  const key = await derive(password, salt, SCRYPT_KEY_BYTES, scryptOptions(N, r, p));
  return ["scrypt", N, r, p, salt.toString("base64"), key.toString("base64")].join("$");
}

/** Constant-time check. A malformed stored hash never matches. */
export async function verifyPassword(password: string, stored: unknown): Promise<boolean> {
  const parsed = parseHash(stored);
  if (!parsed) return false;
  const key = await derive(
    password,
    parsed.salt,
    parsed.hash.length,
    scryptOptions(parsed.N, parsed.r, parsed.p),
  );
  return timingSafeEqual(key, parsed.hash);
}
