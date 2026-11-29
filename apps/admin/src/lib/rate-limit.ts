import { NextResponse } from "next/server";
import { createRateLimitStore, type RateLimitStore } from "./rate-limit-store";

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
 *  1. x-real-ip  -  set by Vercel's edge; client-supplied values are stripped
 *  2. x-vercel-forwarded-for  -  Vercel's own forwarded chain (leftmost = client)
 *  3. x-forwarded-for rightmost hop  -  the trusted-proxy convention: each proxy
 *     appends the peer it received from, so the RIGHTMOST entry is the last
 *     trusted hop, never the client-spoofable leftmost value.
 * On Vercel, (1) or (2) always present, so (3) only matters behind a custom
 * proxy. All entries are format-validated before use; "unknown" is returned
 * when no header is present (which coalesces such callers into one bucket  - 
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
 * Consume a route's two buckets at once: the shared-IP backstop and, when the
 * caller is known, their own.
 *
 * A handler that keys only on the IP makes everyone behind one NAT (school,
 * office, carrier CGNAT) share a single budget, so legitimate users 429 each
 * other. A handler that keys only on the account lets one IP farm unlimited
 * accounts for free. Both dimensions are kept: the IP bucket still caps a
 * single origin, the caller bucket keeps one noisy account from spending the
 * whole neighbourhood's budget.
 *
 * The caller bucket matches the middleware's `user` scope (`mainBucketKey`),
 * so the handler and the route policy always count the same thing. Returns the
 * first failing verdict so the caller can answer with its Retry-After.
 */
export async function rateLimitForCaller(
  request: Request,
  keyPrefix: string,
  spec: RateLimitSpec,
  userId?: string | null
): Promise<{ ok: boolean; retryAfterMs?: number }> {
  const keys = [`${keyPrefix}:ip:${ipKey(request)}`];
  if (userId) keys.push(`${keyPrefix}:user:${userId}`);
  const verdicts = await Promise.all(keys.map((key) => rateLimit({ key, ...spec })));
  return verdicts.find((verdict) => !verdict.ok) ?? { ok: true };
}

/**
 * In-memory sliding-window rate limiter using a Map<string, number[]> of timestamps.
 * Fine for Vercel serverless single-instance deployments; not shared across instances
 * or cold starts. For global guarantees use a shared store (e.g. upstash).
 *
 * The store is created on first use, never at import time (imports must stay
 * side-effect-free; the missing-Upstash alert fires only when a limiter is
 * actually consumed).
 */
let store: RateLimitStore | null = null;
function getStore(): RateLimitStore {
  if (!store) store = createRateLimitStore();
  return store;
}

export type RateLimitSpec = { limit: number; windowMs: number };

/**
 * RateLimitSpec extended with the scope that determines which dimension
 * the rate-limit bucket key uses (ip, user, admin, or global).
 */
export type RateLimitEnforcement = RateLimitSpec & { scope: "ip" | "user" | "admin" | "global" };

export async function rateLimit(opts: { key: string; limit: number; windowMs: number }): Promise<{ ok: boolean; retryAfterMs?: number }> {
  return getStore().consume(opts.key, opts.limit, opts.windowMs);
}

export type ConsumeMany = (keys: string[], limit: number, windowMs: number) => Promise<{ ok: boolean }[]>;

export const consumeMany: ConsumeMany = async (keys, limit, windowMs) => {
  if (keys.length === 0) return [];
  const s = getStore();
  return Promise.all(keys.map((key) => s.consume(key, limit, windowMs)));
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
export const PASSWORD_CHANGE = { limit: 5, windowMs: 3600_000 } as const;
export const OAUTH_START = { limit: 20, windowMs: 3600_000 } as const;
export const ADMIN = { limit: 20, windowMs: 60_000 } as const;

// Billing rate limits  -  generous enough for legitimate flows, tight enough
// to stop abuse of checkout/cancel/plan-change.
export const BILLING_CHECKOUT = { limit: 3, windowMs: 60_000 } as const;
export const BILLING_VERIFY = { limit: 5, windowMs: 60_000 } as const;
export const BILLING_CANCEL = { limit: 5, windowMs: 3_600_000 } as const;
export const BILLING_PLAN_CHANGE = { limit: 3, windowMs: 3_600_000 } as const;
export const BILLING_STATUS = { limit: 30, windowMs: 60_000 } as const;

// Deals  -  reads are shareable, taps are per-viewer interaction, posts are
// brand creation attempts (tight: a real brand posts a handful per hour).
export const DEALS = { limit: 30, windowMs: 60_000 } as const;
export const DEAL_TAP = { limit: 20, windowMs: 60_000 } as const;
export const DEAL_POST = { limit: 10, windowMs: 3_600_000 } as const;

// ---------------------------------------------------------------------------
// Admin panel limits (apps/admin). Kept here rather than in a second copy of
// this module so the IP trust order above can never be forked: DEBT-003 traced
// three different x-forwarded-for trust orders to three separately-maintained
// copies of exactly this file. `npm run verify:lib-fork` fails if the admin
// tree's copy drifts from this one again.
// ---------------------------------------------------------------------------

export const ADMIN_LOGIN_MINUTE = { limit: 3, windowMs: 60_000 } as const;
export const ADMIN_LOGIN_HOUR = { limit: 10, windowMs: 3_600_000 } as const;

export const ADMIN_API = { limit: 20, windowMs: 60_000 } as const;

// Per-route admin API rate limit specs. Referenced by rate-limit-config.ts.
// Read endpoints: generous — a dashboard view fires several GETs at once.
// Write endpoints: tighter — mutations touch the DB and fire audit rows.
export const ADMIN_READ: RateLimitSpec = { limit: 60, windowMs: 60_000 } as const;
export const ADMIN_WRITE: RateLimitSpec = { limit: 20, windowMs: 60_000 } as const;

export function normalizeEmail(value: string): string {
  return value.trim().toLowerCase();
}

function emailBucketKey(email: string): string {
  return `email:${Buffer.from(normalizeEmail(email)).toString("base64url").slice(0, 22)}`;
}

/**
 * Dual-bucket (per-IP + per-email) lockout for the admin password form.
 *
 * Takes the `Headers` rather than calling `headers()` itself: this module is
 * imported by the Edge `proxy`/`middleware` entrypoints, and a `next/headers`
 * import here would drag the dynamic-headers API into the edge bundle. The
 * caller (a server action) already has a request scope.
 */
export async function adminLoginRateLimit(email: string, hdrs: Headers): Promise<number | undefined> {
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
