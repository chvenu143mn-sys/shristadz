import { NextResponse } from "next/server";
import { createRateLimitStore } from "./rate-limit-store";

function isValidIp(ip: string): boolean {
  return /^\d{1,3}\.\d{1,3}\.\d{1,3}\.\d{1,3}$/.test(ip) || /^[0-9a-f:]+$/i.test(ip);
}

function trustedIpFromHeaders(headers: Headers): string {
  const real = headers.get("x-real-ip");
  if (real && isValidIp(real)) return real;
  const vercel = headers.get("x-vercel-forwarded-for");
  if (vercel) {
    const first = vercel.split(",")[0]?.trim();
    if (first && isValidIp(first)) return first;
  }
  const fwd = headers.get("x-forwarded-for");
  if (fwd) {
    const parts = fwd.split(",").map((p) => p.trim()).filter(Boolean).filter(isValidIp);
    if (parts.length > 0) return parts[parts.length - 1]!;
  }
  return "unknown";
}

/**
 * IP for rate limiting. Trust order (highest first):
 *  1. x-real-ip — set by Vercel's edge; client-supplied values are stripped
 *  2. x-vercel-forwarded-for — Vercel's own forwarded chain (leftmost = client)
 *  3. x-forwarded-for rightmost hop — the trusted-proxy convention: each proxy
 *     appends the peer it received from, so the RIGHTMOST entry is the last
 *     trusted hop, never the client-spoofable leftmost value.
 * On Vercel, (1) or (2) always present, so (3) only matters behind a custom
 * proxy. All entries are format-validated before use; "unknown" is returned
 * when no header is present (which coalesces such callers into one bucket —
 * fail-closed for rate limiting, not fail-open).
 */
export function ipKey(request: Request): string {
  return trustedIpFromHeaders(request.headers);
}

/** Same as ipKey but for server actions where only a Headers object is available. */
export function ipKeyFromHeaders(headers: Headers): string {
  return trustedIpFromHeaders(headers);
}

/**
 * In-memory sliding-window rate limiter using a Map<string, number[]> of timestamps.
 * Fine for Vercel serverless single-instance deployments; not shared across instances
 * or cold starts. For global guarantees use a shared store (e.g. upstash).
 */
const store = createRateLimitStore();

export async function rateLimit(opts: { key: string; limit: number; windowMs: number }): Promise<{ ok: boolean; retryAfterMs?: number }> {
  return store.consume(opts.key, opts.limit, opts.windowMs);
}

export type ConsumeMany = (keys: string[], limit: number, windowMs: number) => Promise<{ ok: boolean }[]>;

export const consumeMany: ConsumeMany = async (keys, limit, windowMs) => {
  if (keys.length === 0) return [];
  return Promise.all(keys.map((key) => store.consume(key, limit, windowMs)));
};

/** Canonical 429 response with Retry-After, shared across all rate-limited routes. */
export function rateLimitedResponse(
  retryAfterMs: number,
  message = "Too many requests, slow down"
): NextResponse {
  return NextResponse.json(
    { error: { code: "RATE_LIMITED", message } },
    { status: 429, headers: { "Retry-After": String(Math.ceil(retryAfterMs / 1000)) } }
  );
}

export const LOGIN = { limit: 5, windowMs: 60_000 } as const;
export const LOGIN_HOUR = { limit: 20, windowMs: 3600_000 } as const;
export const LOGIN_DAY = { limit: 100, windowMs: 86_400_000 } as const;
export const SIGNUP = { limit: 3, windowMs: 3600_000 } as const;
export const SIGNUP_DAY = { limit: 5, windowMs: 86_400_000 } as const;
export const RESET = { limit: 10, windowMs: 3600_000 } as const;
export const COMMENTS = { limit: 20, windowMs: 60_000 } as const;
export const LIKES = { limit: 60, windowMs: 60_000 } as const;
export const FOLLOWS = { limit: 30, windowMs: 60_000 } as const;
export const SAVES = { limit: 60, windowMs: 60_000 } as const;
export const SHARES = { limit: 30, windowMs: 60_000 } as const;
export const UPLOAD = { limit: 5, windowMs: 3600_000 } as const;
export const FEEDBACK = { limit: 3, windowMs: 600_000 } as const;
export const PUBLISH = { limit: 10, windowMs: 60_000 } as const;
export const REPORT = { limit: 10, windowMs: 3600_000 } as const;
export const SEARCH = { limit: 30, windowMs: 60_000 } as const;
export const SEARCH_HOUR = { limit: 300, windowMs: 3600_000 } as const;
export const PASSWORD_CHANGE = { limit: 5, windowMs: 3600_000 } as const;
export const OAUTH_START = { limit: 20, windowMs: 3600_000 } as const;
export const ADMIN = { limit: 20, windowMs: 60_000 } as const;

// Billing rate limits — generous enough for legitimate flows, tight enough
// to stop abuse of checkout/cancel/plan-change.
export const BILLING_CHECKOUT = { limit: 3, windowMs: 60_000 } as const;
export const BILLING_VERIFY = { limit: 5, windowMs: 60_000 } as const;
export const BILLING_CANCEL = { limit: 5, windowMs: 3_600_000 } as const;
export const BILLING_PLAN_CHANGE = { limit: 3, windowMs: 3_600_000 } as const;
export const BILLING_STATUS = { limit: 30, windowMs: 60_000 } as const;

// Deals — reads are shareable, taps are per-viewer interaction, posts are
// brand creation attempts (tight: a real brand posts a handful per hour).
export const DEALS = { limit: 30, windowMs: 60_000 } as const;
export const DEAL_TAP = { limit: 20, windowMs: 60_000 } as const;
export const DEAL_POST = { limit: 10, windowMs: 3_600_000 } as const;
