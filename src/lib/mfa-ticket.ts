/**
 * Second-factor ticket primitives for the main app.
 *
 * Runtime-agnostic on purpose: the flow guard (Node server components) issues
 * and reads these, and src/middleware.ts (Edge) verifies them. WebCrypto is the
 * only crypto API present in both runtimes, so HMAC is done through
 * `crypto.subtle` rather than `node:crypto`.
 *
 * Ticket shape: `userId.expiresAt.sig` where
 *   sig = HMAC-SHA256(MFA_SIGNING_SECRET, `userId.expiresAt`)
 * Scoping the signature to the user id means a ticket minted for one account
 * can never satisfy the gate for another.
 *
 *   PENDING    -  proves "password accepted, code not yet entered"
 *   VERIFIED   -  proves "second factor accepted"
 *   NOT_REQ    -  proves "this session has no second factor to check"
 */

export const MFA_PENDING_COOKIE = "gn_mfa_pending";
export const MFA_VERIFIED_COOKIE = "gn_mfa_verified";

// Proof that THIS session was read as "no second factor is active". Without it
// the Edge API gate has to re-read the factor state on every request; with it
// an account that has no MFA pays that read once per window instead. The proof
// is signed over the session identity AND the access token's `iat`, so it dies
// with the token: a refresh, and certainly a new login, cannot inherit it.
export const MFA_NOT_REQUIRED_COOKIE = "gn_mfa_none";
export const MFA_NOT_REQUIRED_TTL_SECONDS = 2 * 60;

export const MFA_PENDING_TTL_SECONDS = 10 * 60;
export const MFA_VERIFIED_TTL_SECONDS = 60 * 60 * 24 * 30;

// Namespace tag for the no-second-factor proof. Deliberately not a UUID:
// `verifyTicket` rejects it, so this ticket can never be replayed as a PENDING
// or VERIFIED one.
const NOT_REQUIRED_TAG = "none";

function signingKey(): string {
  // Dedicated secret only. The service-role key used to be an accepted fallback,
  // which is what pulled a RLS-bypassing credential into the Edge middleware
  // bundle that verifies these tickets (SEC-016). Production has always thrown
  // when nothing is configured; that is the fail-closed behaviour we want.
  const key = process.env.MFA_SIGNING_SECRET;
  if (key) return key;
  if (process.env.NODE_ENV === "production") {
    throw new Error("MFA_SIGNING_SECRET is not configured");
  }
  return "dev-mfa-signing-key";
}

async function hmacHex(key: string, message: string): Promise<string> {
  const cryptoKey = await crypto.subtle.importKey(
    "raw",
    new TextEncoder().encode(key),
    { name: "HMAC", hash: "SHA-256" },
    false,
    ["sign"]
  );
  const sig = await crypto.subtle.sign("HMAC", cryptoKey, new TextEncoder().encode(message));
  return [...new Uint8Array(sig)].map((b) => b.toString(16).padStart(2, "0")).join("");
}

function constantTimeEqual(a: string, b: string): boolean {
  if (a.length !== b.length) return false;
  let diff = 0;
  for (let i = 0; i < a.length; i++) diff |= a.charCodeAt(i) ^ b.charCodeAt(i);
  return diff === 0;
}

/** Mint a signed ticket for `userId`, valid for `ttlSeconds`. */
export async function mintTicket(userId: string, ttlSeconds: number): Promise<string> {
  const exp = Math.floor(Date.now() / 1000) + ttlSeconds;
  const payload = `${userId}.${exp}`;
  return `${payload}.${await hmacHex(signingKey(), payload)}`;
}

/**
 * Verify a ticket and return the userId it was minted for, or null when the
 * ticket is malformed, expired, or has a bad signature.
 *
 * `expectedUserId` (when supplied) additionally binds the ticket to a specific
 * account, closing the "valid cookie from another login" gap.
 */
export async function verifyTicket(
  ticket: string | undefined | null,
  expectedUserId?: string
): Promise<string | null> {
  if (!ticket) return null;
  const parts = ticket.split(".");
  if (parts.length !== 3) return null;
  const [userId, exp, sig] = parts;
  if (!userId || !/^\d+$/.test(exp)) return null;
  // Validate userId format  -  prevents type-safety gaps when multiple ID schemes
  // are in use. Accepts UUID format with or without hyphens.
  const uuidRe = /^[0-9a-f]{8}-?[0-9a-f]{4}-?4[0-9a-f]{3}-?[89ab][0-9a-f]{3}-?[0-9a-f]{12}$/i;
  if (!uuidRe.test(userId)) return null;
  if (Number(exp) <= Math.floor(Date.now() / 1000)) return null;
  const expected = await hmacHex(signingKey(), `${userId}.${exp}`);
  if (!constantTimeEqual(expected, sig)) return null;
  if (expectedUserId && userId !== expectedUserId) return null;
  return userId;
}

function notRequiredPayload(expiresAt: number, userId: string, issuedAt: number): string {
  return `${NOT_REQUIRED_TAG}.${expiresAt}.${userId}.${issuedAt}`;
}

/**
 * Mint the "this session has no second factor" proof. `issuedAt` is the access
 * token's `iat` claim, which is what scopes the proof to one session rather
 * than to one browser.
 */
export async function mintNotRequiredTicket(
  ttlSeconds: number,
  userId: string,
  issuedAt: number
): Promise<string> {
  const exp = Math.floor(Date.now() / 1000) + ttlSeconds;
  const payload = notRequiredPayload(exp, userId, issuedAt);
  return `${NOT_REQUIRED_TAG}.${exp}.${await hmacHex(signingKey(), payload)}`;
}

/**
 * Verify the proof against the CURRENT session identity. Any mismatch  -  a
 * different account, a refreshed or re-issued token  -  fails the signature.
 */
export async function verifyNotRequiredTicket(
  ticket: string | undefined | null,
  userId: string,
  issuedAt: number
): Promise<boolean> {
  if (!ticket) return false;
  const parts = ticket.split(".");
  if (parts.length !== 3) return false;
  const [tag, exp, sig] = parts;
  if (tag !== NOT_REQUIRED_TAG || !/^\d+$/.test(exp)) return false;
  if (Number(exp) <= Math.floor(Date.now() / 1000)) return false;
  const expected = await hmacHex(signingKey(), notRequiredPayload(Number(exp), userId, issuedAt));
  return constantTimeEqual(expected, sig);
}

export const MFA_COOKIE_BASE = {
  httpOnly: true as const,
  sameSite: "lax" as const,
  secure: process.env.NODE_ENV === "production",
  path: "/",
};