import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import {
  invalidateMainPolicyCache,
  mainPolicyCacheSource,
  resolveMainPolicy,
} from "./main-rate-limit-policy";
import { applyRateLimitHeaders, mainBucketKey, rateLimitPolicyHeaders } from "./main-rate-limit-enforce";

/**
 * Main-app policy loader tests. The Supabase REST call is mocked at the
 * `fetch` boundary, so this exercises the real cache, method resolution,
 * fallback and dev-override logic without touching the network.
 */

const h = vi.hoisted(() => ({
  rows: [] as Array<Record<string, unknown>>,
  ok: true,
  calls: 0,
}));

function policyRow(over: Record<string, unknown> = {}): Record<string, unknown> {
  return {
    route_key: "feed",
    method: "GET",
    enabled: true,
    limit_count: 7,
    window_seconds: 30,
    scope: "user",
    category: "read",
    notes: null,
    updated_by: null,
    updated_at: null,
    ...over,
  };
}

beforeEach(() => {
  h.rows = [];
  h.ok = true;
  h.calls = 0;
  invalidateMainPolicyCache();
  vi.stubEnv("NEXT_PUBLIC_SUPABASE_URL", "https://example.supabase.co");
  vi.stubEnv("SUPABASE_SERVICE_ROLE_KEY", "service-role-test-key");
  vi.stubEnv("RATE_LIMIT_DEV_OVERRIDES", "");
  vi.stubGlobal(
    "fetch",
    vi.fn(async () => {
      h.calls++;
      return {
        ok: h.ok,
        status: h.ok ? 200 : 503,
        json: async () => h.rows,
      };
    })
  );
});

afterEach(() => {
  vi.unstubAllEnvs();
  vi.unstubAllGlobals();
  vi.useRealTimers();
});

describe("resolveMainPolicy", () => {
  it("returns an enabled DB override", async () => {
    h.rows = [policyRow()];
    expect(await resolveMainPolicy("feed", "GET")).toEqual({
      limit: 7,
      windowMs: 30_000,
      scope: "user",
    });
    expect(mainPolicyCacheSource("feed", "GET")).toBe("db");
  });

  it("caches for 30s and re-reads after the TTL", async () => {
    vi.useFakeTimers();
    vi.setSystemTime(new Date("2026-10-30T00:00:00Z"));
    h.rows = [policyRow({ limit_count: 7 })];
    expect((await resolveMainPolicy("feed", "GET"))!.limit).toBe(7);

    h.rows = [policyRow({ limit_count: 9 })];
    expect((await resolveMainPolicy("feed", "GET"))!.limit).toBe(7);
    expect(h.calls).toBe(1);

    vi.setSystemTime(new Date("2026-10-30T00:00:31Z"));
    expect((await resolveMainPolicy("feed", "GET"))!.limit).toBe(9);
    expect(h.calls).toBe(2);
  });

  it("falls back to the registry default when no row exists", async () => {
    h.rows = [];
    const p = await resolveMainPolicy("feed", "GET");
    expect(p).toEqual({ limit: 60, windowMs: 60_000, scope: "user" });
    expect(mainPolicyCacheSource("feed", "GET")).toBe("default");
  });

  it("falls back to the registry default when the row is disabled", async () => {
    h.rows = [policyRow({ enabled: false, limit_count: 1, window_seconds: 1, scope: "global" })];
    expect(await resolveMainPolicy("feed", "GET")).toEqual({
      limit: 60,
      windowMs: 60_000,
      scope: "user",
    });
  });

  it("prefers an exact method row over a wildcard row", async () => {
    h.rows = [
      policyRow({ method: "GET", limit_count: 7 }),
      policyRow({ method: "*", limit_count: 99 }),
    ];
    expect((await resolveMainPolicy("feed", "GET"))!.limit).toBe(7);
  });

  it("uses a wildcard row for a method without its own row", async () => {
    h.rows = [policyRow({ method: "*", limit_count: 4, scope: "ip" })];
    expect(await resolveMainPolicy("feed", "PUT")).toEqual({
      limit: 4,
      windowMs: 30_000,
      scope: "ip",
    });
  });

  it("maps HEAD to the GET policy so HEAD cannot bypass a read limit", async () => {
    h.rows = [policyRow({ method: "GET", limit_count: 7 })];
    expect(await resolveMainPolicy("feed", "HEAD")).toEqual({
      limit: 7,
      windowMs: 30_000,
      scope: "user",
    });
  });

  it("returns the registry default on a DB error and caches the failure briefly", async () => {
    h.ok = false;
    const p = await resolveMainPolicy("feed", "GET");
    expect(p).toEqual({ limit: 60, windowMs: 60_000, scope: "user" });
    expect(mainPolicyCacheSource("feed", "GET")).toBe("default");
    expect(h.calls).toBe(1);
  });

  it("returns null for a route the registry does not know", async () => {
    expect(await resolveMainPolicy("no-such-route", "GET")).toBeNull();
  });

  it("applies a dev override only outside production", async () => {
    vi.stubEnv(
      "RATE_LIMIT_DEV_OVERRIDES",
      JSON.stringify({ "feed:GET": { limit: 1, windowMs: 60_000, scope: "ip" } })
    );
    expect(await resolveMainPolicy("feed", "GET")).toEqual({
      limit: 1,
      windowMs: 60_000,
      scope: "ip",
    });
    expect(mainPolicyCacheSource("feed", "GET")).toBe("dev");
    expect(h.calls).toBe(0);

    invalidateMainPolicyCache();
    vi.stubEnv("VERCEL_ENV", "production");
    h.rows = [policyRow({ limit_count: 7 })];
    expect((await resolveMainPolicy("feed", "GET"))!.limit).toBe(7);
  });

  it("ignores malformed dev overrides", async () => {
    vi.stubEnv("RATE_LIMIT_DEV_OVERRIDES", "{not json");
    h.rows = [policyRow({ limit_count: 7 })];
    expect((await resolveMainPolicy("feed", "GET"))!.limit).toBe(7);
  });

  it("invalidateMainPolicyCache clears one key or everything", async () => {
    h.rows = [policyRow()];
    await resolveMainPolicy("feed", "GET");
    invalidateMainPolicyCache("feed", "GET");
    h.rows = [policyRow({ limit_count: 8 })];
    expect((await resolveMainPolicy("feed", "GET"))!.limit).toBe(8);

    invalidateMainPolicyCache();
    h.rows = [policyRow({ limit_count: 9 })];
    expect((await resolveMainPolicy("feed", "GET"))!.limit).toBe(9);
  });
});

describe("mainBucketKey", () => {
  const identity = { ip: "203.0.113.9", userId: "user-1" };

  it("namespaces every bucket under rl:main and includes the method", () => {
    expect(mainBucketKey("feed", "GET", "ip", identity)).toBe("rl:main:feed:GET:ip:203.0.113.9");
    expect(mainBucketKey("feed", "GET", "user", identity)).toBe("rl:main:feed:GET:user:user-1");
    expect(mainBucketKey("feed", "GET", "admin", identity)).toBe("rl:main:feed:GET:admin:user-1");
    expect(mainBucketKey("feed", "GET", "global", identity)).toBe("rl:main:feed:GET");
  });

  it("never collides with the admin namespace", () => {
    expect(mainBucketKey("users", "GET", "ip", identity)).not.toMatch(/^rl:admin:/);
  });

  it("falls back to the trusted IP for a guest on user scope", () => {
    expect(mainBucketKey("feed", "GET", "user", { ip: "198.51.100.7", userId: null })).toBe(
      "rl:main:feed:GET:user:anon:198.51.100.7"
    );
  });

  it("gives GET and POST separate buckets", () => {
    expect(mainBucketKey("me", "GET", "user", identity)).not.toBe(
      mainBucketKey("me", "PATCH", "user", identity)
    );
  });

  it("gives two users separate buckets on user scope", () => {
    expect(mainBucketKey("feed", "GET", "user", { ip: "1.1.1.1", userId: "a" })).not.toBe(
      mainBucketKey("feed", "GET", "user", { ip: "1.1.1.1", userId: "b" })
    );
  });
});

describe("rate-limit headers", () => {
  it("describes the effective policy", () => {
    const headers = rateLimitPolicyHeaders(
      { limit: 30, windowMs: 60_000, scope: "ip" },
      "main",
      "search",
      "GET"
    );
    expect(headers).toEqual({
      "X-RateLimit-Limit": "30",
      "X-RateLimit-Window": "60",
      "X-RateLimit-Scope": "ip",
      "X-RateLimit-Policy": "main:search:GET",
    });
  });

  it("applies headers to a response", () => {
    const response = { headers: new Headers() };
    applyRateLimitHeaders(
      response,
      { limit: 5, windowMs: 120_000, scope: "user" },
      "admin",
      "users",
      "POST"
    );
    expect(response.headers.get("x-ratelimit-limit")).toBe("5");
    expect(response.headers.get("x-ratelimit-window")).toBe("120");
    expect(response.headers.get("x-ratelimit-scope")).toBe("user");
    expect(response.headers.get("x-ratelimit-policy")).toBe("admin:users:POST");
  });
});
