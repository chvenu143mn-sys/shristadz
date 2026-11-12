import "server-only";
import { cookies } from "next/headers";
import {
  MFA_COOKIE,
  MFA_PENDING_COOKIE,
  MFA_PENDING_TTL_SECONDS,
  MFA_COOKIE_TTL_SECONDS,
  signMfaPayload,
  verifySignedParts,
} from "./gate-security";

export { MFA_COOKIE, MFA_PENDING_COOKIE };

export async function issuePendingMfaCookie(userId: string): Promise<void> {
  const exp = Math.floor(Date.now() / 1000) + MFA_PENDING_TTL_SECONDS;
  const signed = await signMfaPayload(userId, exp);
  const store = await cookies();
  store.set(MFA_PENDING_COOKIE, signed, {
    httpOnly: true,
    sameSite: "lax",
    secure: process.env.NODE_ENV === "production",
    path: "/",
    maxAge: MFA_PENDING_TTL_SECONDS,
  });
}

export async function readPendingMfaCookie(): Promise<{ userId: string; expiresAt: number } | null> {
  const store = await cookies();
  const value = store.get(MFA_PENDING_COOKIE)?.value;
  if (!value) return null;
  const parts = await verifySignedParts(value, 3);
  if (!parts) return null;
  const [userId, expRaw] = parts;
  if (!/^\d+$/.test(expRaw)) return null;
  const expiresAt = Number(expRaw);
  if (expiresAt <= Math.floor(Date.now() / 1000)) return null;
  return { userId, expiresAt };
}

export async function clearPendingMfaCookie(): Promise<void> {
  (await cookies()).delete(MFA_PENDING_COOKIE);
}

export async function issueMfaCookie(userId: string): Promise<void> {
  const exp = Math.floor(Date.now() / 1000) + MFA_COOKIE_TTL_SECONDS;
  const signed = await signMfaPayload(userId, exp);
  const store = await cookies();
  store.set(MFA_COOKIE, signed, {
    httpOnly: true,
    sameSite: "lax",
    secure: process.env.NODE_ENV === "production",
    path: "/",
    maxAge: MFA_COOKIE_TTL_SECONDS,
  });
}

export async function readMfaCookie(): Promise<string | null> {
  const store = await cookies();
  const value = store.get(MFA_COOKIE)?.value;
  if (!value) return null;
  const parts = await verifySignedParts(value, 3);
  if (!parts) return null;
  const [userId, expRaw] = parts;
  if (!/^\d+$/.test(expRaw)) return null;
  if (Number(expRaw) <= Math.floor(Date.now() / 1000)) return null;
  return userId;
}
