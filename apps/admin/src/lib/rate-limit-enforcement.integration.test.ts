import { describe, it, expect, vi, beforeEach } from "vitest";

/**
 * Enforcement integration tests for requireAdminWithRateLimit.
 *
 * Unlike rate-limit-scope.test.ts (which unit-tests the pure key builder),
 * this suite runs the REAL session.ts guard against the REAL rate-limit store
 * (MemoryStore, because Upstash env is absent in tests). Only auth, policy
 * resolution and the security sink are mocked.
 *
 * Consequences that are actually verified here:
 *  - the bucket key handed to the store
 *  - bucket sharing/isolation across callers
 *  - real consume() counting, 429 responses and Retry-After headers
 *
 * NOT verified here: Redis/Upstash sharing across Vercel instances.
 */

const h = vi.hoisted(() => ({
  authUser: { id: "admin-1", email: "admin1@x.test" } as { id: string; email: string } | null,
  profile: {
    id: "admin-1",
    email: "admin1@x.test",
    username: "admin1",
    name: "Admin One",
    image: null,
    role: "ADMIN",
    isAdmin: true,
    isVerified: true,
    totpEnabled: false,
    totpSecret: null,
  } as Record<string, unknown> | null,
  policy: null as null | { limit: number; windowMs: number; scope: "ip" | "user" | "admin" | "global" },
  resolveCalls: [] as Array<{ routeKey: string; method: string }>,
  securityEvents: [] as Array<{ type: string; key: string; detail: Record<string, unknown> }>,
}));

vi.mock("@/lib/supabase/server", () => ({
  createClient: async () => ({
    auth: {
      getUser: async () =>
        h.authUser
          ? { data: { user: h.authUser }, error: null }
          : { data: { user: null }, error: { message: "no session" } },
    },
  }),
}));

vi.mock("@/lib/supabase/admin", () => ({
  createAdminClient: () => ({
    from: () => {
      const q: Record<string, unknown> = {};
      q.select = () => q;
      q.eq = () => q;
      q.maybeSingle = async () => ({ data: h.profile, error: null });
      return q;
    },
  }),
}));

vi.mock("next/headers", () => ({
  cookies: async () => ({ get: () => undefined, getAll: () => [], delete: () => {} }),
}));

vi.mock("@/lib/mfa-session", () => ({ readMfaCookie: async () => null }));

vi.mock("@/lib/security-log", () => ({
  logSecurityEvent: async (type: string, _scope: string, key: string, detail: Record<string, unknown>) => {
    h.securityEvents.push({ type, key, detail });
  },
}));

vi.mock("@/lib/rate-limit-policy", () => ({
  resolvePolicy: async (routeKey: string, method: string) => {
    h.resolveCalls.push({ routeKey, method });
    return h.policy;
  },
}));

import { requireAdminWithRateLimit } from "./session";
import { GET as meGET } from "../app/api/me/route";

function req(path: string, ip: string, method = "GET"): Request {
  return new Request(`http://localhost${path}`, { method, headers: { "x-real-ip": ip } });
}

function asAdmin(id: string) {
  h.authUser = { id, email: `${id}@x.test` };
  h.profile = {
    id,
    email: `${id}@x.test`,
    username: id,
    name: id,
    image: null,
    role: "ADMIN",
    isAdmin: true,
    isVerified: true,
    totpEnabled: false,
    totpSecret: null,
  };
}

async function call(path: string, ip: string): Promise<Response | null> {
  const res = await requireAdminWithRateLimit(req(path, ip));
  return "error" in res ? res.error : null;
}

beforeEach(() => {
  h.securityEvents.length = 0;
  h.resolveCalls.length = 0;
  asAdmin("admin-1");
});

describe("scope enforcement against the real MemoryStore", () => {
  it("ip scope: two admins sharing one IP share a bucket", async () => {
    h.policy = { limit: 3, windowMs: 60_000, scope: "ip" };

    asAdmin("admin-A");
    expect(await call("/api/users", "198.51.100.1")).toBeNull();
    expect(await call("/api/users", "198.51.100.1")).toBeNull();

    asAdmin("admin-B");
    expect(await call("/api/users", "198.51.100.1")).toBeNull();

    // 4th request on the same IP bucket, different admin -> blocked
    const blocked = await call("/api/users", "198.51.100.1");
    expect(blocked).not.toBeNull();
    expect(blocked!.status).toBe(429);
  });

  it("ip scope: one admin on two IPs gets separate buckets", async () => {
    h.policy = { limit: 2, windowMs: 60_000, scope: "ip" };
    asAdmin("admin-A");

    expect(await call("/api/videos", "198.51.100.2")).toBeNull();
    expect(await call("/api/videos", "198.51.100.2")).toBeNull();
    expect(await call("/api/videos", "198.51.100.3")).toBeNull();

    // IP .2 bucket is exhausted; .3 still has room -> separate buckets
    expect((await call("/api/videos", "198.51.100.2"))!.status).toBe(429);
    expect(await call("/api/videos", "198.51.100.3")).toBeNull();
  });

  it("user scope: same user shares one bucket across sessions/IPs", async () => {
    h.policy = { limit: 3, windowMs: 60_000, scope: "user" };
    asAdmin("user-shared");

    expect(await call("/api/deals", "198.51.100.4")).toBeNull();
    expect(await call("/api/deals", "198.51.100.4")).toBeNull();
    expect(await call("/api/deals", "198.51.100.5")).toBeNull();

    expect((await call("/api/deals", "198.51.100.5"))!.status).toBe(429);
  });

  it("admin scope: same admin shares a bucket across IPs, another admin does not", async () => {
    h.policy = { limit: 2, windowMs: 60_000, scope: "admin" };

    asAdmin("admin-X");
    expect(await call("/api/moderation", "198.51.100.6")).toBeNull();
    expect(await call("/api/moderation", "198.51.100.7")).toBeNull();
    expect((await call("/api/moderation", "198.51.100.8"))!.status).toBe(429);

    asAdmin("admin-Y");
    expect(await call("/api/moderation", "198.51.100.8")).toBeNull();
  });

  it("global scope: every caller shares one bucket for the route", async () => {
    h.policy = { limit: 2, windowMs: 60_000, scope: "global" };

    asAdmin("admin-1");
    expect(await call("/api/comments", "198.51.100.9")).toBeNull();
    asAdmin("admin-2");
    expect(await call("/api/comments", "198.51.100.10")).toBeNull();
    asAdmin("admin-3");
    expect((await call("/api/comments", "198.51.100.11"))!.status).toBe(429);
  });

  it("non-global scopes stay isolated per route key", async () => {
    h.policy = { limit: 2, windowMs: 60_000, scope: "ip" };
    asAdmin("admin-route");

    expect(await call("/api/categories", "198.51.100.12")).toBeNull();
    expect(await call("/api/categories", "198.51.100.12")).toBeNull();
    expect(await call("/api/brands", "198.51.100.12")).toBeNull();
    expect(await call("/api/brands", "198.51.100.12")).toBeNull();

    expect((await call("/api/categories", "198.51.100.12"))!.status).toBe(429);
    expect((await call("/api/brands", "198.51.100.12"))!.status).toBe(429);
  });

  it("429 carries Retry-After and records a security event", async () => {
    h.policy = { limit: 1, windowMs: 60_000, scope: "ip" };
    asAdmin("admin-retry");
    expect(await call("/api/settings", "198.51.100.13")).toBeNull();

    const blocked = await call("/api/settings", "198.51.100.13");
    expect(blocked!.status).toBe(429);
    const retryAfter = Number(blocked!.headers.get("retry-after"));
    expect(Number.isFinite(retryAfter)).toBe(true);
    expect(retryAfter).toBeGreaterThanOrEqual(1);
    expect(retryAfter).toBeLessThanOrEqual(60);

    expect(h.securityEvents.some((e) => e.type === "rate_limit_blocked")).toBe(true);
  });

  it("unauthenticated callers get 401 before any policy bucket is consumed", async () => {
    h.policy = { limit: 1, windowMs: 60_000, scope: "admin" };
    h.authUser = null;
    h.profile = null;

    const unauth = await requireAdminWithRateLimit(req("/api/me", "198.51.100.14"));
    expect("error" in unauth).toBe(true);
    if ("error" in unauth) expect(unauth.error.status).toBe(401);

    // Admin-specific policy must not have been resolved for an unauthenticated call.
    expect(h.resolveCalls).toHaveLength(0);

    // The first authenticated request is still allowed -> the failed call
    // consumed no policy bucket.
    asAdmin("admin-late");
    const first = await requireAdminWithRateLimit(req("/api/me", "198.51.100.14"));
    expect("user" in first).toBe(true);
  });

  it("real GET /api/me handler returns 429 with Retry-After after the limit", async () => {
    h.policy = { limit: 2, windowMs: 60_000, scope: "admin" };
    asAdmin("admin-endpoint");

    const r1 = await meGET(req("/api/me", "198.51.100.15"));
    const r2 = await meGET(req("/api/me", "198.51.100.15"));
    const r3 = await meGET(req("/api/me", "198.51.100.15"));

    expect(r1.status).toBe(200);
    expect(r2.status).toBe(200);
    expect(r3.status).toBe(429);
    expect(Number(r3.headers.get("retry-after"))).toBeGreaterThanOrEqual(1);
  });
});
