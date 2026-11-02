import "server-only";

import { cookies } from "next/headers";
import {
  MFA_COOKIE_BASE,
  MFA_NOT_REQUIRED_COOKIE,
  MFA_PENDING_COOKIE,
  MFA_PENDING_TTL_SECONDS,
  MFA_VERIFIED_COOKIE,
  MFA_VERIFIED_TTL_SECONDS,
  mintTicket,
  verifyTicket,
} from "@/lib/mfa-ticket";

/**
 * Server-side (Node) accessors for the second-factor cookies. The ticket
 * crypto lives in src/lib/mfa-ticket.ts so the Edge middleware can verify the
 * exact same format; this module only owns the cookie jar reads/writes.
 */

export async function issuePendingMfaSession(userId: string): Promise<void> {
  (await cookies()).set(MFA_PENDING_COOKIE, await mintTicket(userId, MFA_PENDING_TTL_SECONDS), {
    ...MFA_COOKIE_BASE,
    maxAge: MFA_PENDING_TTL_SECONDS,
  });
}

/**
 * Reads never throw: a missing MFA_SIGNING_SECRET (SEC-016 removed the
 * service-role fallback that used to cover for it) must fail CLOSED  -  "no
 * ticket"  -  rather than 500 every server component that consults the gate.
 * Minting still throws, so a caller can never believe a ticket was issued.
 */

export async function readPendingMfaSession(): Promise<string | null> {
  const store = await cookies();
  return verifyTicket(store.get(MFA_PENDING_COOKIE)?.value).catch(() => null);
}

export async function clearPendingMfaSession(): Promise<void> {
  (await cookies()).delete(MFA_PENDING_COOKIE);
}

export async function issueVerifiedMfaSession(userId: string): Promise<void> {
  (await cookies()).set(MFA_VERIFIED_COOKIE, await mintTicket(userId, MFA_VERIFIED_TTL_SECONDS), {
    ...MFA_COOKIE_BASE,
    maxAge: MFA_VERIFIED_TTL_SECONDS,
  });
}

export async function readVerifiedMfaSession(userId: string): Promise<boolean> {
  const store = await cookies();
  return (await verifyTicket(store.get(MFA_VERIFIED_COOKIE)?.value, userId).catch(() => null)) !== null;
}

export async function clearVerifiedMfaSession(): Promise<void> {
  (await cookies()).delete(MFA_VERIFIED_COOKIE);
}

/**
 * Drop the cached "this session needs no second factor" proof. It is scoped to
 * (sub, iat) so it cannot be carried into a later login, but leaving it in the
 * browser across a sign-out still keeps second-factor state alive between
 * sessions and lets the Edge gate skip the live read for the rest of its TTL.
 */
export async function clearNotRequiredMfaSession(): Promise<void> {
  (await cookies()).delete(MFA_NOT_REQUIRED_COOKIE);
}