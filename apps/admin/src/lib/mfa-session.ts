import "server-only";
import { cookies } from "next/headers";
import { createHmac } from "crypto";

export const MFA_COOKIE = "gn_admin_mfa";
export const MFA_PENDING_COOKIE = "gn_admin_mfa_pending";

const MFA_TTL_SECONDS = 5 * 60;
const MFA_COOKIE_TTL_SECONDS = 60 * 60 * 24 * 30;

function signingKey(): string {
  const key = process.env.ADMIN_ACCESS_KEY;
  if (!key) {
    if (process.env.NODE_ENV === "production") {
      throw new Error("ADMIN_ACCESS_KEY is not configured");
    }
    return "dev-mfa-signing-key";
  }
  return key;
}

function sign(payload: string): string {
  return createHmac("sha256", signingKey()).update(payload).digest("hex");
}

export async function issuePendingMfaCookie(userId: string): Promise<void> {
  const payload = `${userId}.${Math.floor(Date.now() / 1000) + MFA_TTL_SECONDS}`;
  const store = await cookies();
  store.set(MFA_PENDING_COOKIE, `${payload}.${sign(payload)}`, {
    httpOnly: true,
    sameSite: "lax",
    secure: process.env.NODE_ENV === "production",
    path: "/",
    maxAge: MFA_TTL_SECONDS,
  });
}

export async function readPendingMfaCookie(): Promise<{ userId: string; expiresAt: number } | null> {
  const store = await cookies();
  const value = store.get(MFA_PENDING_COOKIE)?.value;
  if (!value) return null;
  const parts = value.split(".");
  if (parts.length !== 3) return null;
  const [userId, exp, sig] = parts;
  if (!/^\d+$/.test(exp)) return null;
  const expected = sign(`${userId}.${exp}`);
  const a = Buffer.from(sig);
  const b = Buffer.from(expected);
  if (a.length !== b.length) return null;
  let diff = 0;
  for (let i = 0; i < a.length; i++) diff |= a[i] ^ b[i];
  if (diff !== 0) return null;
  const expiresAt = Number(exp);
  if (expiresAt <= Math.floor(Date.now() / 1000)) return null;
  return { userId, expiresAt };
}

export async function clearPendingMfaCookie(): Promise<void> {
  (await cookies()).delete(MFA_PENDING_COOKIE);
}

export async function issueMfaCookie(userId: string): Promise<void> {
  const payload = `${userId}.${Math.floor(Date.now() / 1000) + MFA_COOKIE_TTL_SECONDS}`;
  const store = await cookies();
  store.set(MFA_COOKIE, `${payload}.${sign(payload)}`, {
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
  const parts = value.split(".");
  if (parts.length !== 3) return null;
  const [userId, exp, sig] = parts;
  if (!/^\d+$/.test(exp)) return null;
  if (Number(exp) <= Math.floor(Date.now() / 1000)) return null;
  const expected = sign(`${userId}.${exp}`);
  const a = Buffer.from(sig);
  const b = Buffer.from(expected);
  if (a.length !== b.length) return null;
  let diff = 0;
  for (let i = 0; i < a.length; i++) diff |= a[i] ^ b[i];
  if (diff !== 0) return null;
  return userId;
}