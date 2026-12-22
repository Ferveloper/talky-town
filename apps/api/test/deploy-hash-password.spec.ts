import { execFileSync } from "node:child_process";
import { resolve } from "node:path";
import { describe, expect, it } from "vitest";
import { isValidPasswordHash, verifyPassword } from "../src/auth/password-hash";

// deploy/demo/set-password.sh stores the output of this script; the API must accept it.
const script = resolve(__dirname, "../../../deploy/demo/hash-password.mjs");
const hashWithScript = (password: string) =>
  execFileSync(process.execPath, [script], { input: password, encoding: "utf8" }).trim();

describe("deploy/demo/hash-password.mjs", () => {
  it("writes the format the demo login verifier accepts", async () => {
    const stored = hashWithScript("correct horse battery staple");
    expect(stored).toMatch(/^scrypt\$16384\$8\$1\$[A-Za-z0-9+/]+=*\$[A-Za-z0-9+/]+=*$/);
    expect(isValidPasswordHash(stored)).toBe(true);
    await expect(verifyPassword("correct horse battery staple", stored)).resolves.toBe(true);
    await expect(verifyPassword("correct horse battery stapl", stored)).resolves.toBe(false);
  });

  it("normalizes the password like the verifier (NFKC) and strips one trailing newline", async () => {
    const stored = hashWithScript("ｐａｓｓｗｏｒｄ-ｄｅｍｏ-12\n");
    await expect(verifyPassword("password-demo-12", stored)).resolves.toBe(true);
  });
});
