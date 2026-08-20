import { NextResponse } from "next/server";
import { headers } from "next/headers";
import { createRateLimitStore } from "./rate-limit-store";

const store = createRateLimitStore();

function isValidIp(ip: string): boolean {
  return /^\d{1,3}\.\d{1,3}\.\d{1,3}\.\d{1,3}$/.test(ip) || /^[0-9a-f:]+$/i.test(ip);
}

function trustedIpFromHeaders(h: Headers): string {
  const real = h.get("x-real-ip");
  if (real && isValidIp(real)) return real;
  const vercel = h.get("x-vercel-forwarded-for");
  if (vercel) {
    const first = vercel.split(",")[0]?.trim();
    if (first && isValidIp(first)) return first;
  }
  const fwd = h.get("x-forwarded-for");
  if (fwd) {
    const parts = fwd.split(",").map((p) => p.trim()).filter(Boolean).filter(isValidIp);
    if (parts.length > 0) return parts[parts.length - 1]!;
  }
  return "unknown";
}

export function ipKey(request: Request): string {
  return trustedIpFromHeaders(request.headers);
}

export function ipKeyFromHeaders(h: Headers): string {
  return trustedIpFromHeaders(h);
}

export async function rateLimit(opts: {
  key: string;
  limit: number;
  windowMs: number;
}): Promise<{ ok: boolean; retryAfterMs?: number }> {
  return store.consume(opts.key, opts.limit, opts.windowMs);
}

export function rateLimitedResponse(
  retryAfterMs: number,
  message = "Too many requests, slow down"
): NextResponse {
  return NextResponse.json(
    { error: { code: "RATE_LIMITED", message } },
    { status: 429, headers: { "Retry-After": String(Math.ceil(retryAfterMs / 1000)) } }
  );
}

export function normalizeEmail(value: string): string {
  return value.trim().toLowerCase();
}

function emailBucketKey(email: string): string {
  return `email:${Buffer.from(normalizeEmail(email)).toString("base64url").slice(0, 22)}`;
}

export const ADMIN_LOGIN_MINUTE = { limit: 3, windowMs: 60_000 } as const;
export const ADMIN_LOGIN_HOUR = { limit: 10, windowMs: 3_600_000 } as const;

export async function adminLoginRateLimit(email: string): Promise<number | undefined> {
  const hdrs = await headers();
  const ip = trustedIpFromHeaders(hdrs);
  const emailKey = emailBucketKey(email);
  const results = await Promise.all([
    rateLimit({ key: `admin-login:ip:${ip}`, ...ADMIN_LOGIN_MINUTE }),
    rateLimit({ key: `admin-login:ip:${ip}`, ...ADMIN_LOGIN_HOUR }),
    rateLimit({ key: `admin-login:${emailKey}`, ...ADMIN_LOGIN_MINUTE }),
    rateLimit({ key: `admin-login:${emailKey}`, ...ADMIN_LOGIN_HOUR }),
  ]);
  const blocked = results.find((r) => !r.ok);
  return blocked?.retryAfterMs ?? undefined;
}

export const ADMIN_API = { limit: 20, windowMs: 60_000 } as const;
