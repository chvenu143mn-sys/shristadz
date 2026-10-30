import { describe, it, expect, vi, beforeEach, afterEach } from "vitest";

/**
 * Tests the REAL rate-limit-policy loader (cache, fallbacks, persistence
 * wiring) with a mocked Supabase admin client acting as a tiny in-memory table.
 *
 * This verifies module behaviour and the documented 30s cache contract. It is
 * NOT a live-database test: no Supabase request is made.
 */

const h = vi.hoisted(() => ({
  rows: [] as Array<Record<string, unknown>>,
  dbCalls: 0,
  error: null as null | { message: string },
  upserted: [] as Array<Record<string, unknown>>,
}));

vi.mock("@/lib/supabase/admin", () => ({
  createAdminClient: () => ({
    from: () => {
      const state: { method?: string } = {};
      const q: Record<string, unknown> = {
        select: () => q,
        eq: (col: string, val: unknown) => {
          if (col === "method") state.method = String(val);
          return q;
        },
        order: async () => {
          h.dbCalls++;
          return { data: h.rows, error: h.error };
        },
        maybeSingle: async () => {
          h.dbCalls++;
          if (h.error) return { data: null, error: h.error };
          return { data: h.rows.find((r) => r.method === state.method) ?? null, error: null };
        },
      };
      q.upsert = (row: Record<string, unknown>) => {
        h.upserted.push(row);
        h.rows = h.rows
          .filter((r) => !(r.route_key === row.route_key && r.method === row.method))
          .concat(row);
        return q;
      };
      q.delete = () => q;
      return q;
    },
  }),
}));

import {
  resolvePolicy,
  upsertPolicy,
  deletePolicy,
  listAllPolicies,
  invalidatePolicyCache,
} from "./rate-limit-policy";

function row(over: Record<string, unknown> = {}): Record<string, unknown> {
  return {
    route_key: "users",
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
  h.dbCalls = 0;
  h.error = null;
  h.upserted = [];
  invalidatePolicyCache();
});

afterEach(() => {
  vi.useRealTimers();
});

describe("resolvePolicy — cache and fallbacks", () => {
  it("fresh DB policy is returned with its configured scope", async () => {
    h.rows = [row()];
    const p = await resolvePolicy("users", "GET");
    expect(p).toEqual({ limit: 7, windowMs: 30_000, scope: "user" });
    expect(h.dbCalls).toBe(1);
  });

  it("cache hit does not hit the database again", async () => {
    h.rows = [row()];
    await resolvePolicy("users", "GET");
    h.rows = [row({ limit_count: 99 })];
    const second = await resolvePolicy("users", "GET");
    expect(second!.limit).toBe(7);
    expect(h.dbCalls).toBe(1);
  });

  it("re-reads after the documented 30s TTL and applies the new policy", async () => {
    vi.useFakeTimers();
    vi.setSystemTime(new Date("2026-10-29T00:00:00Z"));

    h.rows = [row({ limit_count: 7 })];
    const first = await resolvePolicy("users", "GET");
    expect(first!.limit).toBe(7);

    h.rows = [row({ limit_count: 9 })];
    const cached = await resolvePolicy("users", "GET");
    expect(cached!.limit).toBe(7);

    vi.setSystemTime(new Date("2026-10-29T00:00:31Z"));
    const refreshed = await resolvePolicy("users", "GET");
    expect(refreshed!.limit).toBe(9);
    expect(h.dbCalls).toBe(2);
  });

  it("disabled DB override falls back to the hardcoded default (scope ip)", async () => {
    h.rows = [row({ enabled: false, limit_count: 1, window_seconds: 1, scope: "global" })];
    const p = await resolvePolicy("users", "GET");
    expect(p).toEqual({ limit: 20, windowMs: 60_000, scope: "ip" });
  });

  it("missing DB policy falls back to the hardcoded default (scope ip)", async () => {
    h.rows = [];
    const p = await resolvePolicy("videos", "GET");
    expect(p).toEqual({ limit: 60, windowMs: 60_000, scope: "ip" });
  });

  it("DB error falls back to the hardcoded default, never to no limit", async () => {
    h.error = { message: "db down" };
    const p = await resolvePolicy("deals", "GET");
    expect(p).toEqual({ limit: 60, windowMs: 60_000, scope: "ip" });
  });

  it("unknown route with no default returns null", async () => {
    h.rows = [];
    expect(await resolvePolicy("no-such-route", "GET")).toBeNull();
  });

  it("falls back to a wildcard-method row when no method-specific row exists", async () => {
    h.rows = [row({ method: "*", limit_count: 4, scope: "admin" })];
    const p = await resolvePolicy("settings", "GET");
    expect(p).toEqual({ limit: 4, windowMs: 30_000, scope: "admin" });
  });
});

describe("policy persistence wiring", () => {
  it("upsertPolicy stores the chosen scope and invalidates the cache so enforcement picks it up immediately", async () => {
    h.rows = [row({ route_key: "settings", method: "*", limit_count: 60, scope: "admin" })];
    const before = await resolvePolicy("settings", "GET");
    expect(before!.limit).toBe(60);

    const saved = await upsertPolicy({
      routeKey: "settings",
      method: "*",
      enabled: true,
      limitCount: 5,
      windowSeconds: 120,
      scope: "user",
      category: "write",
      updatedBy: "admin-1",
    });
    expect(saved.ok).toBe(true);
    expect(h.upserted.at(-1)).toMatchObject({
      route_key: "settings",
      method: "*",
      limit_count: 5,
      window_seconds: 120,
      scope: "user",
      enabled: true,
    });

    // No waiting for TTL: upsertPolicy must have invalidated the cache.
    const after = await resolvePolicy("settings", "GET");
    expect(after).toEqual({ limit: 5, windowMs: 120_000, scope: "user" });
  });

  it("listAllPolicies surfaces the saved override and its scope", async () => {
    await upsertPolicy({
      routeKey: "settings",
      method: "*",
      enabled: true,
      limitCount: 5,
      windowSeconds: 120,
      scope: "user",
      category: "write",
      updatedBy: "admin-1",
    });

    const all = await listAllPolicies();
    const settings = all.find((p) => p.routeKey === "settings");
    expect(settings).toBeDefined();
    expect(settings!.hasOverride).toBe(true);
    expect(settings!.scope).toBe("user");
    expect(settings!.limitCount).toBe(5);
  });

  it("a disabled row reports the effective default (scope ip), not its stored values", async () => {
    h.rows = [row({ route_key: "users", method: "*", enabled: false, limit_count: 1, window_seconds: 1, scope: "global" })];

    const all = await listAllPolicies();
    const users = all.find((p) => p.routeKey === "users");
    expect(users).toMatchObject({
      hasOverride: false,
      enabled: false,
      limitCount: 20,
      windowSeconds: 60,
      scope: "ip",
    });
  });

  it("a route with no DB row reports the hardcoded default with scope ip", async () => {
    h.rows = [];

    const all = await listAllPolicies();
    const videos = all.find((p) => p.routeKey === "videos");
    expect(videos).toMatchObject({
      hasOverride: false,
      enabled: false,
      limitCount: 60,
      windowSeconds: 60,
      scope: "ip",
    });
  });

  it("deletePolicy invalidates the cache so the next resolve re-reads the DB", async () => {
    h.rows = [row({ route_key: "videos", method: "GET", limit_count: 3 })];
    await resolvePolicy("videos", "GET");
    const callsAfterWarm = h.dbCalls;

    const removed = await deletePolicy("videos", "GET");
    expect(removed.ok).toBe(true);

    h.rows = [];
    const after = await resolvePolicy("videos", "GET");
    expect(after).toEqual({ limit: 60, windowMs: 60_000, scope: "ip" });
    // Re-read = method-specific lookup (miss) + wildcard lookup (miss).
    expect(h.dbCalls).toBe(callsAfterWarm + 2);
  });
});
