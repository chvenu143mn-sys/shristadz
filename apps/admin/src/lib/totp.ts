import "server-only";
import { createHmac, randomBytes, timingSafeEqual } from "node:crypto";

const BASE32_ALPHABET = "ABCDEFGHIJKLMNOPQRSTUVWXYZ234567";
const STEP_SECONDS = 30;
const CODE_LENGTH = 6;

/**
 * Constant-time comparison of two 6-digit codes (SEC-021). `===` short-circuits
 * on the first differing character, which is a deviation from the pattern the
 * rest of the auth code uses (src/lib/mfa-ticket.ts:64, the webhook signature
 * checks). Over a network the signal sits far below the noise floor, so this is
 * a consistency fix rather than a demonstrated break  -  but it costs nothing.
 */
function codesMatch(expected: string, provided: string): boolean {
  const a = Buffer.from(expected, "utf8");
  const b = Buffer.from(provided, "utf8");
  if (a.length !== b.length) return false;
  return timingSafeEqual(a, b);
}

export function generateSecret(): string {
  const bytes = randomBytes(20);
  let bits = "";
  for (const b of bytes) bits += b.toString(2).padStart(8, "0");
  let secret = "";
  for (let i = 0; i + 5 <= bits.length; i += 5) {
    secret += BASE32_ALPHABET[Number.parseInt(bits.slice(i, i + 5), 2)];
  }
  return secret;
}

function base32Decode(secret: string): Buffer {
  const cleaned = secret.toUpperCase().replace(/=+$/g, "");
  let bits = "";
  for (const ch of cleaned) {
    const idx = BASE32_ALPHABET.indexOf(ch);
    if (idx === -1) throw new Error("Invalid base32 character in secret");
    bits += idx.toString(2).padStart(5, "0");
  }
  const bytes: number[] = [];
  for (let i = 0; i + 8 <= bits.length; i += 8) {
    bytes.push(Number.parseInt(bits.slice(i, i + 8), 2));
  }
  return Buffer.from(bytes);
}

function hotp(secret: Buffer, counter: number): string {
  const buf = Buffer.alloc(8);
  buf.writeBigUInt64BE(BigInt(counter));
  const hmac = createHmac("sha1", secret).update(buf).digest();
  const offset = hmac[hmac.length - 1] & 0x0f;
  const code =
    ((hmac[offset] & 0x7f) << 24) |
    ((hmac[offset + 1] & 0xff) << 16) |
    ((hmac[offset + 2] & 0xff) << 8) |
    (hmac[offset + 3] & 0xff);
  return (code % 10 ** CODE_LENGTH).toString().padStart(CODE_LENGTH, "0");
}

export function totpAt(secret: string, timeSeconds: number): string {
  const counter = Math.floor(timeSeconds / STEP_SECONDS);
  return hotp(base32Decode(secret), counter);
}

/** Constant-time check of `code` against the TOTP value at `timeSeconds`. */
export function totpMatches(secret: string, timeSeconds: number, code: string): boolean {
  return codesMatch(totpAt(secret, timeSeconds), code);
}

export function verifyTotp(secret: string, code: string, window = 1): boolean {
  const cleaned = code.replace(/\s+/g, "");
  if (!/^\d{6}$/.test(cleaned)) return false;
  const now = Math.floor(Date.now() / 1000);
  // Every step in the window is evaluated rather than returning on the first
  // match, so the response cannot be used to tell which step matched.
  let ok = false;
  for (let i = -window; i <= window; i++) {
    if (totpMatches(secret, now + i * STEP_SECONDS, cleaned)) ok = true;
  }
  return ok;
}

/**
 * `otpauth://` enrolment URI.
 *
 * `issuer` is a parameter (defaulting to the consumer brand) rather than a
 * hardcoded constant so the admin panel can label its authenticator entry
 * "Getnayi Admin" while sharing one implementation with the main app. Both
 * apps run identical RFC 6238 code  -  DEBT-003's drift guard
 * (`npm run verify:lib-fork`) fails if these two copies diverge again.
 */
export function otpauthUri(secret: string, email: string, issuer = "Getnayi"): string {
  const label = encodeURIComponent(`${issuer}:${email}`);
  return `otpauth://totp/${label}?secret=${encodeURIComponent(secret)}&issuer=${encodeURIComponent(issuer)}&digits=6&period=30&algorithm=SHA1`;
}

export function isTotpSecretValid(secret: string): boolean {
  try {
    base32Decode(secret);
    return true;
  } catch {
    return false;
  }
}
