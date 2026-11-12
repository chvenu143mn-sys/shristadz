// Centralized admin gate / MFA / idle-security primitives.
//
// Single home for the secret-link gate ticket crypto, the MFA verified-cookie
// scheme, the cookie names, the TTLs, and the admin-role predicate. These were
// historically duplicated across proxy.ts, app/gate/route.ts, lib/mfa-session.ts
// and lib/session.ts; every copy that drifted silently broke (or weakened) one
// of the security seams. Everything here is runtime-neutral (no next/server,
// no server-only, no node:crypto) so the proxy, route handlers, server actions
// and lib modules all consume the same implementation.

export const GATE_COOKIE = "gn_admin_gate";
export const MFA_COOKIE = "gn_admin_mfa";
export const MFA_PENDING_COOKIE = "gn_admin_mfa_pending";
export const IDLE_COOKIE = "gn_admin_last_active";

/** Every cookie that belongs to an admin session; cleared together on logout/idle. */
export const SESSION_COOKIE_NAMES = [
  GATE_COOKIE,
  MFA_COOKIE,
  MFA_PENDING_COOKIE,
  IDLE_COOKIE,
] as const;

export const GATE_TICKET_TTL_SECONDS = 24 * 60 * 60;
export const MFA_PENDING_TTL_SECONDS = 5 * 60;
export const MFA_COOKIE_TTL_SECONDS = 60 * 60 * 24 * 30;

export const IDLE_TIMEOUT_DEFAULT_SECONDS = 28800;

export function idleTimeoutMs(envSeconds?: string): number {
  const seconds =
    Number.parseInt(
      envSeconds ?? process.env.ADMIN_IDLE_TIMEOUT_SECONDS ?? String(IDLE_TIMEOUT_DEFAULT_SECONDS),
      10
    ) || IDLE_TIMEOUT_DEFAULT_SECONDS;
  return seconds * 1000;
}

export function adminAccessKey(): string {
  return (process.env.ADMIN_ACCESS_KEY ?? "").trim();
}

/**
 * Signing key for MFA cookies. Production refuses to sign without a configured
 * key; dev falls back to a fixed key (historical behavior preserved).
 */
function mfaSigningKey(): string {
  const key = adminAccessKey();
  if (key) return key;
  if (process.env.NODE_ENV === "production") {
    throw new Error("ADMIN_ACCESS_KEY is not configured");
  }
  return "dev-mfa-signing-key";
}

export async function sha256Hex(input: string): Promise<string> {
  const digest = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(input));
  return [...new Uint8Array(digest)].map((b) => b.toString(16).padStart(2, "0")).join("");
}

export async function hmacHex(key: string, message: string): Promise<string> {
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

export function constantTimeEqual(a: string, b: string): boolean {
  if (a.length !== b.length) return false;
  let diff = 0;
  for (let i = 0; i < a.length; i++) diff |= a.charCodeAt(i) ^ b.charCodeAt(i);
  return diff === 0;
}

// ---------------------------------------------------------------------------
// Secret-link gate ticket: exp.<uaHash>.<sig>
// sig = HMAC-SHA256(ADMIN_ACCESS_KEY, `exp.${uaHash}`)
// ---------------------------------------------------------------------------

export async function signGateTicket(uaHash: string, expSeconds: number): Promise<string> {
  const sig = await hmacHex(adminAccessKey(), `${expSeconds}.${uaHash}`);
  return `${expSeconds}.${uaHash}.${sig}`;
}

export async function verifyGateTicket(ticket: string, ua: string): Promise<boolean> {
  const gateKey = adminAccessKey();
  if (!gateKey) return false;

  const parts = ticket.split(".");
  if (parts.length !== 3) return false;
  const [exp, uaHash, sig] = parts;
  if (!/^\d+$/.test(exp)) return false;
  if (Number(exp) <= Math.floor(Date.now() / 1000)) return false;

  const expectedSig = await hmacHex(gateKey, `${exp}.${uaHash}`);
  if (!constantTimeEqual(expectedSig, sig)) return false;

  const currentUaHash = await sha256Hex(ua);
  return constantTimeEqual(currentUaHash, uaHash);
}

// ---------------------------------------------------------------------------
// One-time unlock token (POST /gate -> GET /gate?token=...): exp.nonce.uaHash.sig
// sig = HMAC-SHA256(ADMIN_ACCESS_KEY, `unlock.${exp}.${nonce}.${uaHash}`)
// ---------------------------------------------------------------------------

export function signUnlockToken(
  gateKey: string,
  exp: number,
  nonce: string,
  uaHash: string
): Promise<string> {
  return hmacHex(gateKey, `unlock.${exp}.${nonce}.${uaHash}`);
}

// ---------------------------------------------------------------------------
// MFA verified-cookie: userId.exp.sig
// sig = HMAC-SHA256(ADMIN_ACCESS_KEY, `userId.exp`)
// ---------------------------------------------------------------------------

export async function signMfaPayload(userId: string, expSeconds: number): Promise<string> {
  const sig = await hmacHex(mfaSigningKey(), `${userId}.${expSeconds}`);
  return `${userId}.${expSeconds}.${sig}`;
}

export async function verifyMfaTicket(ticket: string, userId: string): Promise<boolean> {
  const gateKey = adminAccessKey();
  if (!gateKey) return false;

  const parts = ticket.split(".");
  if (parts.length !== 3) return false;
  const [cookieUserId, exp, sig] = parts;
  if (cookieUserId !== userId) return false;
  if (!/^\d+$/.test(exp)) return false;
  if (Number(exp) <= Math.floor(Date.now() / 1000)) return false;

  const expectedSig = await hmacHex(gateKey, `${cookieUserId}.${exp}`);
  return constantTimeEqual(expectedSig, sig);
}

/**
 * Verify a signed `payload.sig` value (any of the above formats) and return the
 * payload parts (excluding the signature) on success. Uses the MFA signing key
 * (same key family as the gate: ADMIN_ACCESS_KEY).
 */
export async function verifySignedParts(
  value: string,
  partCount: number
): Promise<string[] | null> {
  const parts = value.split(".");
  if (parts.length !== partCount) return null;
  const payload = parts.slice(0, -1).join(".");
  const sig = parts[parts.length - 1]!;
  const expected = await hmacHex(mfaSigningKey(), payload);
  return constantTimeEqual(expected, sig) ? parts.slice(0, -1) : null;
}

// ---------------------------------------------------------------------------
// Authorization predicate
// ---------------------------------------------------------------------------

export type AdminProfileLike = { isAdmin?: boolean | null; role?: string | null };

export function isAdminRole(profile: AdminProfileLike | null | undefined): boolean {
  return Boolean(profile?.isAdmin) || profile?.role === "ADMIN";
}
