import { randomBytes, scryptSync, timingSafeEqual } from "node:crypto";
import { DomainError } from "../errors.ts";

// scrypt N=2^17, r=8, p=1 (the OWASP Password Storage Cheat Sheet setting). N is stored
// in each hash, so it can be raised later; old hashes are upgraded at the next sign-in.
const N = Number(process.env.PAWFOLIO_SCRYPT_N ?? 2 ** 17);
const KEYLEN = 32;

export function checkPasswordStrength(pw: string): void {
  if (typeof pw !== "string" || pw.length < 10) throw new DomainError("invalid", "password must have at least 10 characters");
  if (pw.length > 200) throw new DomainError("invalid", "password must have at most 200 characters");
}

/** Format: scrypt$N$r$p$saltB64$hashB64 */
export function hashPassword(pw: string): string {
  checkPasswordStrength(pw);
  const salt = randomBytes(16);
  const hash = scryptSync(pw.normalize("NFKC"), salt, KEYLEN, { N, r: 8, p: 1, maxmem: 256 * N * 8 });
  return `scrypt$${N}$8$1$${salt.toString("base64")}$${hash.toString("base64")}`;
}

export function verifyPassword(pw: string, stored: string): boolean {
  const parts = stored.split("$");
  if (parts.length !== 6 || parts[0] !== "scrypt") return false;
  const [n, r, p] = [Number(parts[1]), Number(parts[2]), Number(parts[3])];
  const salt = Buffer.from(parts[4], "base64");
  const expected = Buffer.from(parts[5], "base64");
  const actual = scryptSync(String(pw).normalize("NFKC"), salt, expected.length, { N: n, r, p, maxmem: 256 * n * r });
  return timingSafeEqual(actual, expected);
}

/** True when the stored hash uses weaker settings than today's, so it should be rehashed after login. */
export function needsRehash(stored: string): boolean {
  return Number(stored.split("$")[1]) < N;
}
