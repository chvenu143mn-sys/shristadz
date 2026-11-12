import { describe, it, expect, vi, beforeEach, afterEach } from "vitest";

/**
 * Tests the REAL rate-limit-policy loader (cache, fallbacks, persistence
 * wiring, two-app routing) with a mocked Supabase admin client acting as two
 * tiny in-memory tables.
 *
 * This verifies module behaviour and the documented 30s cache contract. It is
 * NOT a live-database test: no Supabase request is made.
 */

const h = vi.hoisted(() => ({
  mainRows: [] as Array<Record<string, unknown>>,
  adminRows: [] as Array<Record<string, unknown>>,
  dbCalls: 0,
  error: null as null | { message: string },
  upserted: [] as Array<{ table: string; row: Record<string, unknown> }>,
  deleted: [] as Array<{ table: string; routeKey: string; method: string }>,
}));

vi.mock("@/lib/supabase/admin", () => ({
  createAdminClient: () => ({
    from: (table: string) => {
      const isMain = table === "main_rate_limit_policies";
      const rows = () => (isMain ? h.mainRows : h.adminRows);
      const state: { routeKey?: string; method?: string; deleting?: boolean } = {};

      const q: Record<string, unknown> = {
        select: () => q,
        eq: (col: string, val: unknown) => {
          if (col === "route_key") state.routeKey = String(val);
          if (col === "method") state.method = String(val);
          return q;
        },
        then: (resolve: (value: unknown) => void) => {
          if (h.error) return resolve({ data: null, error: h.error });
          if (state.deleting) {
            const kept = rows().filter(
              (r) =>
                !(
                  r.route_key === state.routeKey &&
                  String(r.method).toUpperCase() === String(state.method).toUpperCase()
                )
            );
            if (isMain) h.mainRows = kept;
            else h.adminRows = kept;
            h.deleted.push({
              table,
              routeKey: state.routeKey ?? "",
              method: state.method ?? "",
            });
            return resolve({ data: null, error: null });
          }
          h.dbCalls++;
          const data = rows().filter(
            (r) => state.routeKey === undefined || r.route_key === state.routeKey
          );
          return resolve({ data, error: null });
        },
        upsert: (row: Record<string, unknown>) => {
          h.upserted.push({ table, row });
          const kept = rows().filter(
            (r) => !(r.route_key === row.route_key && r.method === row.method)
          );
          kept.push(row);
          if (isMain) h.mainRows = kept;
          else h.adminRows = kept;
          return { error: null };
        },
        delete: () => {
          state.deleting = true;
          return q;
        },
      };
      return q;
    },
  }),
}));

import {
  resolvePolicy,
  upsertPolicy,
  deletePolicy,
  listAllPolicies,
  validatePolicyInput,
  getExactPolicyRow,
  policySummary,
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
  h.mainRows = [];
  h.adminRows = [];
  h.dbCalls = 0;
  h.error = null;
  h.upserted = [];
  h.deleted = [];
  invalidatePolicyCache();
});

afterEach(() => {
  vi.useRealTimers();
});

describe("resolvePolicy — admin cache and fallbacks", () => {
  it("fresh DB policy is returned with its configured scope", async () => {
    h.adminRows = [row()];
    const p = await resolvePolicy("users", "GET");
    expect(p).toEqual({ limit: 7, windowMs: 30_000, scope: "user" });
    expect(h.dbCalls).toBe(1);
  });

  it("cache hit does not hit the database again", async () => {
    h.adminRows = [row()];
    await resolvePolicy("users", "GET");
    h.adminRows = [row({ limit_count: 99 })];
    const second = await resolvePolicy("users", "GET");
    expect(second!.limit).toBe(7);
    expect(h.dbCalls).toBe(1);
  });

  it("re-reads after the documented 30s TTL and applies the new policy", async () => {
    vi.useFakeTimers();
    vi.setSystemTime(new Date("2026-10-29T00:00:00Z"));

    h.adminRows = [row({ limit_count: 7 })];
    const first = await resolvePolicy("users", "GET");
    expect(first!.limit).toBe(7);

    h.adminRows = [row({ limit_count: 9 })];
    const cached = await resolvePolicy("users", "GET");
    expect(cached!.limit).toBe(7);

    vi.setSystemTime(new Date("2026-10-29T00:00:31Z"));
    const refreshed = await resolvePolicy("users", "GET");
    expect(refreshed!.limit).toBe(9);
    expect(h.dbCalls).toBe(2);
  });

  it("method-specific row wins over a wildcard row", async () => {
    h.adminRows = [
      row({ method: "GET", limit_count: 7 }),
      row({ method: "*", limit_count: 99 }),
    ];
    const p = await resolvePolicy("users", "GET");
    expect(p!.limit).toBe(7);
  });

  it("falls back to a wildcard-method row when no method-specific row exists", async () => {
    h.adminRows = [row({ route_key: "settings", method: "*", limit_count: 4, scope: "admin" })];
    const p = await resolvePolicy("settings", "GET");
    expect(p).toEqual({ limit: 4, windowMs: 30_000, scope: "admin" });
  });

  it("disabled DB override falls back to the hardcoded default", async () => {
    h.adminRows = [row({ enabled: false, limit_count: 1, window_seconds: 1, scope: "global" })];
    const p = await resolvePolicy("users", "GET");
    expect(p).toEqual({ limit: 60, windowMs: 60_000, scope: "admin" });
  });

  it("missing DB policy falls back to the hardcoded default", async () => {
    h.adminRows = [];
    const p = await resolvePolicy("videos", "GET");
    expect(p).toEqual({ limit: 60, windowMs: 60_000, scope: "admin" });
  });

  it("DB error falls back to the hardcoded default, never to no limit", async () => {
    h.error = { message: "db down" };
    const p = await resolvePolicy("deals", "GET");
    expect(p).toEqual({ limit: 60, windowMs: 60_000, scope: "admin" });
  });

  it("unknown route with no default returns null", async () => {
    h.adminRows = [];
    expect(await resolvePolicy("no-such-route", "GET")).toBeNull();
  });

  it("resolves the per-method defaults from the registry", async () => {
    h.adminRows = [];
    expect(await resolvePolicy("users", "GET")).toEqual({
      limit: 60,
      windowMs: 60_000,
      scope: "admin",
    });
    expect(await resolvePolicy("users", "PATCH")).toEqual({
      limit: 20,
      windowMs: 60_000,
      scope: "admin",
    });
    expect(await resolvePolicy("users-plan-grant", "POST")).toEqual({
      limit: 10,
      windowMs: 60_000,
      scope: "admin",
    });
  });
});

describe("policy persistence wiring", () => {
  it("upsertPolicy stores the chosen scope and invalidates the cache so enforcement picks it up immediately", async () => {
    h.adminRows = [row({ route_key: "maintenance", method: "*", limit_count: 60, scope: "admin" })];
    const before = await resolvePolicy("maintenance", "GET");
    expect(before!.limit).toBe(60);

    const saved = await upsertPolicy({
      app: "admin",
      routeKey: "maintenance",
      method: "*",
      enabled: true,
      limitCount: 5,
      windowSeconds: 120,
      scope: "user",
      category: "write",
      updatedBy: "admin-1",
    });
    expect(saved.ok).toBe(true);
    expect(h.upserted.at(-1)?.table).toBe("admin_rate_limit_policies");
    expect(h.upserted.at(-1)?.row).toMatchObject({
      route_key: "maintenance",
      method: "*",
      limit_count: 5,
      window_seconds: 120,
      scope: "user",
      enabled: true,
    });

    const after = await resolvePolicy("maintenance", "GET");
    expect(after).toEqual({ limit: 5, windowMs: 120_000, scope: "user" });
  });

  it("upsertPolicy routes main-app overrides to main_rate_limit_policies", async () => {
    const saved = await upsertPolicy({
      app: "main",
      routeKey: "me",
      method: "GET",
      enabled: true,
      limitCount: 3,
      windowSeconds: 60,
      scope: "user",
      category: "read",
      updatedBy: "admin-1",
    });
    expect(saved.ok).toBe(true);
    expect(h.upserted.at(-1)?.table).toBe("main_rate_limit_policies");
    expect(h.mainRows).toHaveLength(1);
    expect(h.adminRows).toHaveLength(0);
  });

  it("listAllPolicies surfaces the saved admin override and its scope", async () => {
    await upsertPolicy({
      app: "admin",
      routeKey: "maintenance",
      method: "*",
      enabled: true,
      limitCount: 5,
      windowSeconds: 120,
      scope: "user",
      category: "write",
      updatedBy: "admin-1",
    });

    const all = await listAllPolicies({ app: "admin" });
    const settings = all.find((p) => p.app === "admin" && p.routeKey === "maintenance");
    expect(settings).toBeDefined();
    expect(settings!.hasOverride).toBe(true);
    expect(settings!.scope).toBe("user");
    expect(settings!.limitCount).toBe(5);
  });

  it("lists both applications when no app filter is given", async () => {
    const all = await listAllPolicies();
    expect(all.some((p) => p.app === "main")).toBe(true);
    expect(all.some((p) => p.app === "admin")).toBe(true);
    expect(policySummary(all).main).toBeGreaterThan(0);
    expect(policySummary(all).admin).toBeGreaterThan(0);
  });

  it("a disabled row reports the effective default, not its stored values", async () => {
    h.adminRows = [
      row({ route_key: "users", method: "*", enabled: false, limit_count: 1, window_seconds: 1, scope: "global" }),
    ];

    const all = await listAllPolicies({ app: "admin" });
    const users = all.find((p) => p.app === "admin" && p.routeKey === "users");
    expect(users).toMatchObject({
      hasOverride: false,
      enabled: false,
      limitCount: 60,
      windowSeconds: 60,
      scope: "admin",
    });
  });

  it("a route with no DB row reports the hardcoded default", async () => {
    h.adminRows = [];

    const all = await listAllPolicies({ app: "admin" });
    const videos = all.find((p) => p.app === "admin" && p.routeKey === "videos" && p.method === "GET");
    expect(videos).toMatchObject({
      hasOverride: false,
      enabled: false,
      limitCount: 60,
      windowSeconds: 60,
      scope: "admin",
    });
  });

  it("surfaces orphaned DB rows instead of hiding them", async () => {
    h.adminRows = [row({ route_key: "ghost-route", method: "*", limit_count: 1 })];
    const all = await listAllPolicies({ app: "admin" });
    const ghost = all.find((p) => p.routeKey === "ghost-route");
    expect(ghost).toBeDefined();
    expect(ghost!.orphaned).toBe(true);
    expect(ghost!.source).toBe("orphaned");
    expect(policySummary(all).orphaned).toBe(1);
  });

  it("deletePolicy invalidates the cache so the next resolve re-reads the DB", async () => {
    h.adminRows = [row({ route_key: "videos", method: "GET", limit_count: 3 })];
    await resolvePolicy("videos", "GET");
    const callsAfterWarm = h.dbCalls;

    const removed = await deletePolicy("admin", "videos", "GET");
    expect(removed.ok).toBe(true);
    expect(h.deleted.at(-1)).toMatchObject({
      table: "admin_rate_limit_policies",
      routeKey: "videos",
      method: "GET",
    });

    h.adminRows = [];
    const after = await resolvePolicy("videos", "GET");
    expect(after).toEqual({ limit: 60, windowMs: 60_000, scope: "admin" });
    expect(h.dbCalls).toBe(callsAfterWarm + 1);
  });

  it("deletePolicy targets the main table for main-app rows", async () => {
    h.mainRows = [row({ route_key: "me", method: "GET", limit_count: 3 })];
    const removed = await deletePolicy("main", "me", "GET");
    expect(removed.ok).toBe(true);
    expect(h.deleted.at(-1)?.table).toBe("main_rate_limit_policies");
    expect(h.mainRows).toHaveLength(0);
  });

  it("getExactPolicyRow does not return a wildcard row for an exact-method lookup", async () => {
    h.mainRows = [row({ route_key: "me", method: "*", limit_count: 9 })];
    expect(await getExactPolicyRow("main", "me", "GET")).toBeNull();
    expect(await getExactPolicyRow("main", "me", "*")).not.toBeNull();
  });
});

describe("validatePolicyInput", () => {
  const base = {
    app: "main" as const,
    routeKey: "me",
    method: "GET",
    enabled: true,
    limitCount: 10,
    windowSeconds: 60,
    scope: "user" as const,
    category: "read" as const,
    updatedBy: "admin-1",
  };

  it("accepts a valid main-app policy", () => {
    expect(validatePolicyInput(base)).toEqual({ ok: true });
  });

  it("rejects an unknown route key", () => {
    expect(validatePolicyInput({ ...base, routeKey: "ghost" })).toMatchObject({ ok: false });
  });

  it("rejects a method the route does not expose", () => {
    expect(validatePolicyInput({ ...base, method: "DELETE" })).toMatchObject({ ok: false });
  });

  it("rejects an invalid scope", () => {
    expect(validatePolicyInput({ ...base, scope: "tenant" as never })).toMatchObject({ ok: false });
  });

  it("rejects non-positive limits and windows", () => {
    expect(validatePolicyInput({ ...base, limitCount: 0 })).toMatchObject({ ok: false });
    expect(validatePolicyInput({ ...base, windowSeconds: 0 })).toMatchObject({ ok: false });
    expect(validatePolicyInput({ ...base, limitCount: 100_001 })).toMatchObject({ ok: false });
  });

  it("rejects an admin category outside the DB enum", () => {
    expect(
      validatePolicyInput({
        ...base,
        app: "admin",
        routeKey: "users",
        method: "GET",
        scope: "admin",
        category: "search" as never,
      })
    ).toMatchObject({ ok: false });
  });

  it("accepts wildcard methods for a known key", () => {
    expect(validatePolicyInput({ ...base, method: "*" })).toEqual({ ok: true });
  });
});
