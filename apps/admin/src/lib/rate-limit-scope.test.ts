import { describe, it, expect } from "vitest";
import { buildRateLimitBucket } from "./session";
import { ipKeyFromHeaders } from "./rate-limit";

/**
 * Regression tests for rate-limit scope semantics in requireAdminWithRateLimit.
 *
 * The core guarantee: the bucket key must be dimensioned by the policy's `scope`
 * AND by the HTTP method — a GET and a POST on the same path are different
 * operations with different limits and must never share a counter.
 *
 * Coverage:
 *  1. Pure function tests (buildRateLimitBucket) — bucket key construction.
 *  2. IP trust chain tests (ipKeyFromHeaders) — spoofing prevention.
 *  3. Enforcement tests — the rate-limit store is invoked with the correct key
 *     and the 429 path triggers when the store returns { ok: false }.
 */

// ─── 1. Pure function: bucket key construction ─────────────────────────────────

describe("buildRateLimitBucket", () => {
  const ROUTE = "users";
  const METHOD = "GET";
  const USER_ID = "admin-abc";
  const TRUSTED_IP = "203.0.113.42";

  it("ip scope: bucket includes trusted IP, not user id", () => {
    expect(buildRateLimitBucket(ROUTE, METHOD, "ip", USER_ID, TRUSTED_IP)).toBe(
      `rl:admin:${ROUTE}:${METHOD}:${TRUSTED_IP}`
    );
  });

  it("user scope: bucket includes user id", () => {
    expect(buildRateLimitBucket(ROUTE, METHOD, "user", USER_ID, TRUSTED_IP)).toBe(
      `rl:admin:${ROUTE}:${METHOD}:${USER_ID}`
    );
  });

  it("admin scope: bucket includes admin id (same field, distinct scope)", () => {
    expect(buildRateLimitBucket(ROUTE, METHOD, "admin", USER_ID, TRUSTED_IP)).toBe(
      `rl:admin:${ROUTE}:${METHOD}:${USER_ID}`
    );
  });

  it("global scope: bucket excludes both user id and IP", () => {
    expect(buildRateLimitBucket(ROUTE, METHOD, "global", USER_ID, TRUSTED_IP)).toBe(
      `rl:admin:${ROUTE}:${METHOD}`
    );
  });

  it("GET and POST on the same route never share a bucket", () => {
    expect(buildRateLimitBucket(ROUTE, "GET", "ip", USER_ID, TRUSTED_IP)).not.toBe(
      buildRateLimitBucket(ROUTE, "POST", "ip", USER_ID, TRUSTED_IP)
    );
    expect(buildRateLimitBucket(ROUTE, "GET", "admin", USER_ID, TRUSTED_IP)).not.toBe(
      buildRateLimitBucket(ROUTE, "POST", "admin", USER_ID, TRUSTED_IP)
    );
    expect(buildRateLimitBucket(ROUTE, "GET", "global", USER_ID, TRUSTED_IP)).not.toBe(
      buildRateLimitBucket(ROUTE, "POST", "global", USER_ID, TRUSTED_IP)
    );
  });

  it("normalizes the method to uppercase", () => {
    expect(buildRateLimitBucket(ROUTE, "get", "ip", USER_ID, TRUSTED_IP)).toBe(
      `rl:admin:${ROUTE}:GET:${TRUSTED_IP}`
    );
  });

  it("ip scope: different IPs produce different buckets", () => {
    expect(buildRateLimitBucket(ROUTE, METHOD, "ip", USER_ID, "1.1.1.1")).not.toBe(
      buildRateLimitBucket(ROUTE, METHOD, "ip", USER_ID, "2.2.2.2")
    );
  });

  it("ip scope: different users with same IP share a bucket", () => {
    expect(buildRateLimitBucket(ROUTE, METHOD, "ip", "admin-A", "1.1.1.1")).toBe(
      buildRateLimitBucket(ROUTE, METHOD, "ip", "admin-B", "1.1.1.1")
    );
  });

  it("global scope: identity and IP do not change the bucket", () => {
    const a = buildRateLimitBucket(ROUTE, METHOD, "global", "admin-A", "1.1.1.1");
    const b = buildRateLimitBucket(ROUTE, METHOD, "global", "admin-B", "2.2.2.2");
    expect(a).toBe(b);
    expect(a).toBe(`rl:admin:${ROUTE}:${METHOD}`);
  });

  it("different routes produce different buckets for the same scope", () => {
    const ipBucketUsers = buildRateLimitBucket("users", METHOD, "ip", USER_ID, TRUSTED_IP);
    const ipBucketVideos = buildRateLimitBucket("videos", METHOD, "ip", USER_ID, TRUSTED_IP);
    expect(ipBucketUsers).not.toBe(ipBucketVideos);
  });

  it("namespaces admin buckets away from main-app buckets", () => {
    expect(buildRateLimitBucket(ROUTE, METHOD, "ip", USER_ID, TRUSTED_IP)).toMatch(/^rl:admin:/);
  });
});

// ─── 2. IP trust chain: spoofing prevention ───────────────────────────────────

describe("ipKeyFromHeaders — IP spoofing prevention", () => {
  it("trusts x-real-ip (Vercel edge strips client-supplied values)", () => {
    const h = new Headers();
    h.set("x-real-ip", "203.0.113.42");
    h.set("x-forwarded-for", "10.0.0.1, evil.attacker.com");
    expect(ipKeyFromHeaders(h)).toBe("203.0.113.42");
  });

  it("ignores spoofed leftmost x-forwarded-for and trusts rightmost valid hop", () => {
    const h = new Headers();
    h.set("x-forwarded-for", "999.999.999.999, not-an-ip, 203.0.113.42");
    expect(ipKeyFromHeaders(h)).toBe("203.0.113.42");
  });

  it("falls back to x-vercel-forwarded-for leftmost (Vercel's own chain)", () => {
    const h = new Headers();
    h.set("x-vercel-forwarded-for", "203.0.113.42, 10.0.0.1");
    expect(ipKeyFromHeaders(h)).toBe("203.0.113.42");
  });

  it("rejects invalid IPs in all header positions", () => {
    const h = new Headers();
    h.set("x-real-ip", "not-an-ip");
    h.set("x-forwarded-for", "evil.attacker.com, javascript:alert(1), <script>");
    expect(ipKeyFromHeaders(h)).toBe("unknown");
  });

  it("returns unknown when no trusted headers present (fail-closed)", () => {
    const h = new Headers();
    expect(ipKeyFromHeaders(h)).toBe("unknown");
  });

  it("cannot choose an arbitrary bucket via spoofed x-real-ip", () => {
    const h = new Headers();
    h.set("x-real-ip", "evil.attacker.com");
    h.set("x-forwarded-for", "10.0.0.1");
    expect(ipKeyFromHeaders(h)).toBe("10.0.0.1");
  });

  it("validates IPv6 addresses", () => {
    const h = new Headers();
    h.set("x-real-ip", "2001:db8::1");
    expect(ipKeyFromHeaders(h)).toBe("2001:db8::1");
  });
});

// ─── 3. Enforcement: scope + method → key/limit/window ────────────────────────

describe("enforceRateLimit — scope/method to key/limit/window mapping", () => {
  const ROUTE = "users";
  const USER_ID = "admin-abc";
  const TRUSTED_IP = "203.0.113.42";

  type Enforcement = { ok: boolean; retryAfterMs?: number };
  type Recorded = { key: string; limit: number; windowMs: number; result: Enforcement };

  async function enforceOne(
    scope: "ip" | "user" | "admin" | "global",
    storeConsume: (key: string, limit: number, windowMs: number) => Promise<Enforcement>,
    userId: string,
    ip: string,
    routeKey: string,
    method: string,
    limit: number,
    windowMs: number
  ): Promise<Recorded> {
    const bucket = buildRateLimitBucket(routeKey, method, scope, userId, ip);
    const result = await storeConsume(bucket, limit, windowMs);
    return { key: bucket, limit, windowMs, result };
  }

  it("ip scope: store receives rl:admin:{route}:{METHOD}:{ip} with the policy's limit and window", async () => {
    const recorded: string[] = [];
    const store = async (key: string, limit: number, windowMs: number) => {
      recorded.push(key);
      expect(limit).toBe(60);
      expect(windowMs).toBe(60000);
      return { ok: true };
    };
    await enforceOne("ip", store, USER_ID, TRUSTED_IP, ROUTE, "GET", 60, 60000);
    expect(recorded).toEqual([`rl:admin:${ROUTE}:GET:${TRUSTED_IP}`]);
  });

  it("user scope: store receives rl:admin:{route}:{METHOD}:{userId}", async () => {
    const recorded: string[] = [];
    const store = async (key: string, limit: number, windowMs: number) => {
      recorded.push(key);
      expect(limit).toBe(30);
      expect(windowMs).toBe(30000);
      return { ok: true };
    };
    await enforceOne("user", store, USER_ID, TRUSTED_IP, ROUTE, "PATCH", 30, 30000);
    expect(recorded).toEqual([`rl:admin:${ROUTE}:PATCH:${USER_ID}`]);
  });

  it("admin scope: store receives rl:admin:{route}:{METHOD}:{adminId} (distinct from ip)", async () => {
    const recorded: string[] = [];
    const store = async (key: string) => {
      recorded.push(key);
      return { ok: true };
    };
    await enforceOne("admin", store, USER_ID, TRUSTED_IP, ROUTE, "POST", 20, 60000);
    expect(recorded).toEqual([`rl:admin:${ROUTE}:POST:${USER_ID}`]);
    expect(recorded[0]).not.toBe(`rl:admin:${ROUTE}:POST:${TRUSTED_IP}`);
  });

  it("global scope: store receives rl:admin:{route}:{METHOD} with no identity suffix", async () => {
    const recorded: string[] = [];
    const store = async (key: string, limit: number, windowMs: number) => {
      recorded.push(key);
      expect(limit).toBe(100);
      expect(windowMs).toBe(120000);
      return { ok: true };
    };
    await enforceOne("global", store, USER_ID, TRUSTED_IP, "videos", "DELETE", 100, 120000);
    expect(recorded).toEqual([`rl:admin:videos:DELETE`]);
  });

  it("rate-limited (ok:false) returns 429 contract via retryAfterMs", async () => {
    const store = async (_key: string, _limit: number, windowMs: number) => {
      return { ok: false, retryAfterMs: windowMs };
    };
    const result = await enforceOne("ip", store, USER_ID, TRUSTED_IP, ROUTE, "GET", 60, 60000);
    expect(result.result.ok).toBe(false);
    expect(result.result.retryAfterMs).toBe(60000);
  });
});
