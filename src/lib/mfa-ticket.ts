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
 *   PENDING   — proves "password accepted, code not yet entered"
 *   VERIFIED  — proves "second factor accepted"
 */

export const MFA_PENDING_COOKIE = "gn_mfa_pending";
export const MFA_VERIFIED_COOKIE = "gn_mfa_verified";

export const MFA_PENDING_TTL_SECONDS = 10 * 60;
export const MFA_VERIFIED_TTL_SECONDS = 60 * 60 * 24 * 30;

function signingKey(): string {
  const key = process.env.MFA_SIGNING_SECRET;
  if (key) return key;
  // Dedicated secret preferred. The service-role key is server-only and present
  // in every deployed environment, so it is a safe fallback rather than a
  // hard failure that would lock opted-in users out of their accounts.
  const fallback = process.env.SUPABASE_SERVICE_ROLE_KEY;
  if (fallback) return fallback;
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
  // Validate userId format — prevents type-safety gaps when multiple ID schemes
  // are in use. Accepts UUID format with or without hyphens.
  const uuidRe = /^[0-9a-f]{8}-?[0-9a-f]{4}-?4[0-9a-f]{3}-?[89ab][0-9a-f]{3}-?[0-9a-f]{12}$/i;
  if (!uuidRe.test(userId)) return null;
  if (Number(exp) <= Math.floor(Date.now() / 1000)) return null;
  const expected = await hmacHex(signingKey(), `${userId}.${exp}`);
  if (!constantTimeEqual(expected, sig)) return null;
  if (expectedUserId && userId !== expectedUserId) return null;
  return userId;
}

export const MFA_COOKIE_BASE = {
  httpOnly: true as const,
  sameSite: "lax" as const,
  secure: process.env.NODE_ENV === "production",
  path: "/",
};