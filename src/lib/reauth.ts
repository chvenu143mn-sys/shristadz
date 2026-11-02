import "server-only";

import { cookies } from "next/headers";
import { MFA_COOKIE_BASE, mintTicket, verifyTicket } from "@/lib/mfa-ticket";

/**
 * "Recently re-authenticated" ticket for destructive reads and writes.
 *
 * Same shape as the second-factor tickets in src/lib/mfa-ticket.ts
 * (`userId.expiresAt.sig`, HMAC-SHA256), so there is exactly one ticket format in
 * the app, but a separate namespace: this proves a live password check
 * (POST /api/me/verify-password), not that a second factor was satisfied. A
 * ticket minted for one account can never satisfy the gate for another.
 *
 * It exists because the most comprehensive read in the app  -  GET /api/me/export,
 * which returns the entire personal dataset  -  had only a 3/hour per-user limit
 * and no re-authentication, while /api/me/verify-password already existed
 * precisely for "re-authentication for destructive actions". A stolen session, a
 * shared device or an XSS could otherwise turn one GET into a complete dump.
 */

export const REAUTH_COOKIE = "gn_reauth";
export const REAUTH_TTL_SECONDS = 15 * 60;

export async function issueReauthTicket(userId: string): Promise<void> {
  (await cookies()).set(
    REAUTH_COOKIE,
    await mintTicket(userId, REAUTH_TTL_SECONDS),
    { ...MFA_COOKIE_BASE, maxAge: REAUTH_TTL_SECONDS }
  );
}

/**
 * True only when this browser proved the password for THIS account recently.
 * Any signing failure is a "no": a misconfigured secret must deny the export,
 * not serve it.
 */
export async function readReauthTicket(userId: string): Promise<boolean> {
  const raw = (await cookies()).get(REAUTH_COOKIE)?.value;
  if (!raw) return false;
  return (await verifyTicket(raw, userId).catch(() => null)) !== null;
}