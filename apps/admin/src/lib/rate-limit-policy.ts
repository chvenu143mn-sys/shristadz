import "server-only";
import { createAdminClient } from "@/lib/supabase/admin";
import type { RateLimitSpec, RateLimitEnforcement } from "./rate-limit";
import { ADMIN_RATE_LIMITS, ROUTE_DEFINITIONS, type AdminRateLimitKey, type RouteCategory, type RouteAuth } from "./rate-limit-config";

/**
 * Runtime-editable rate-limit policy loader.
 *
 * Each admin API route has a HARDCODED default in ADMIN_RATE_LIMITS (the
 * "baseline" protection). An optional row in the `admin_rate_limit_policies`
 * table can override that default with an administrator-chosen value, or be
 * DISABLED (enabled=false) to explicitly fall back to the hardcoded default.
 *
 * The loader reads from the database first, falls back to the hardcoded
 * default, and caches results for a bounded TTL. If the database is
 * unreachable, the last cached value (or the hardcoded default) is used so
 * protection is never silently removed.
 */

const CACHE_TTL_MS = 30_000; // 30 seconds

type PolicyRow = {
  route_key: string;
  method: string;
  enabled: boolean;
  limit_count: number;
  window_seconds: number;
  scope: string;
  category: string;
  notes: string | null;
  updated_by: string | null;
  updated_at: string | null;
};

type CacheEntry = {
  spec: RateLimitSpec;
  scope: string;
  category: string;
  enabled: boolean;
  notes: string | null;
  updatedBy: string | null;
  updatedAt: string | null;
  expiresAt: number;
};

// In-memory cache: route_key + method → cached policy
const policyCache = new Map<string, CacheEntry>();

/** Build a cache key from route key + method. */
function cacheKey(routeKey: string, method: string): string {
  return `${routeKey}:${method}`;
}

/** Read the hardcoded default for a route key, or undefined if unknown. */
function hardcodedDefault(routeKey: AdminRateLimitKey): RateLimitSpec | undefined {
  return ADMIN_RATE_LIMITS[routeKey];
}

/**
 * Fetch the policy for a single route from the database.
 * Returns the raw row or null if no DB policy exists.
 */
async function fetchPolicyFromDb(routeKey: string, method: string): Promise<PolicyRow | null> {
  const admin = createAdminClient();
  const { data, error } = await admin
    .from("admin_rate_limit_policies")
    .select("*")
    .eq("route_key", routeKey)
    .eq("method", method)
    .maybeSingle();

  if (error) {
    console.error("[rate-limit-policy] DB read error (falling back to default):", error.message);
    return null;
  }
  return (data ?? null) as PolicyRow | null;
}

/**
 * Fetch ALL policies from the database in one query (for the admin UI).
 */
async function fetchAllPoliciesFromDb(): Promise<PolicyRow[]> {
  const admin = createAdminClient();
  const { data, error } = await admin
    .from("admin_rate_limit_policies")
    .select("*")
    .order("route_key");

  if (error) {
    console.error("[rate-limit-policy] DB bulk read error:", error.message);
    return [];
  }
  return (data ?? []) as PolicyRow[];
}

/**
 * Resolve the effective rate-limit spec for a given route + method.
 *
 * Resolution order:
 * 1. DB policy with enabled=true → use its values.
 * 2. DB policy with enabled=false → explicitly fall back to hardcoded default.
 * 3. No DB policy → use hardcoded default.
 * 4. No hardcoded default either → return null (no route-specific limit).
 *
 * On DB read failure, returns the hardcoded default (or null) so protection
 * is never silently removed — fail-closed for limits, fail-open only to the
 * baseline ADMIN_API ceiling enforced by the broad guard.
 */
export async function resolvePolicy(
  routeKey: string,
  method: string
): Promise<RateLimitEnforcement | null> {
  // Check cache first — cache always stores windowMs in milliseconds
  const key = cacheKey(routeKey, method);
  const cached = policyCache.get(key);
  if (cached && cached.expiresAt > Date.now()) {
    // DB override enabled → return the DB values (already in ms)
    // DB override disabled OR no DB policy → fall back to hardcoded default
    if (cached.enabled) {
      return { ...cached.spec, scope: cached.scope as RateLimitEnforcement["scope"] };
    }
    const defaultSpec = hardcodedDefault(routeKey as AdminRateLimitKey);
    if (defaultSpec) {
      return { ...defaultSpec, scope: "ip" };
    }
    return null;
  }

  // Try the "*" wildcard method first, then the specific method
  const methodSpecific = await fetchPolicyFromDb(routeKey, method);
  const wildcard = methodSpecific ? null : await fetchPolicyFromDb(routeKey, "*");
  const row = methodSpecific ?? wildcard;

  // Cache the result (windowMs always stored in milliseconds)
  if (row) {
    const cacheEntry: CacheEntry = {
      spec: { limit: row.limit_count, windowMs: row.window_seconds * 1000 },
      scope: row.scope,
      category: row.category,
      enabled: row.enabled,
      notes: row.notes,
      updatedBy: row.updated_by,
      updatedAt: row.updated_at,
      expiresAt: Date.now() + CACHE_TTL_MS,
    };
    policyCache.set(key, cacheEntry);

    // If the DB policy is enabled, use it (windowMs already in ms)
    if (row.enabled) {
      return { ...cacheEntry.spec, scope: cacheEntry.scope as RateLimitEnforcement["scope"] };
    }
    // DB policy exists but is disabled — fall through to hardcoded default
  }

  // Fall back to hardcoded default
  const defaultSpec = hardcodedDefault(routeKey as AdminRateLimitKey);
  if (defaultSpec) {
    // Cache the fallback too, so we don't hit the DB on every request
    const fallbackEntry: CacheEntry = {
      spec: defaultSpec,
      scope: "default",
      category: "default",
      enabled: false,
      notes: null,
      updatedBy: null,
      updatedAt: null,
      expiresAt: Date.now() + CACHE_TTL_MS,
    };
    policyCache.set(key, fallbackEntry);
    return { ...defaultSpec, scope: "ip" };
  }

  return null;
}

/**
 * Fetch all policies joined with route definitions for the admin UI.
 * Returns all DB-configured policies (each method row) and the effective defaults.
 */
export async function listAllPolicies(): Promise<RoutePolicyView[]> {
  const dbRows = await fetchAllPoliciesFromDb();
  const dbMap = new Map<string, PolicyRow>();
  for (const row of dbRows) {
    dbMap.set(cacheKey(row.route_key, row.method), row);
  }

  const result: RoutePolicyView[] = [];
  const seenRoutes = new Set<string>();

  // First, emit every DB row (including method-specific ones). `hasOverride`
  // below marks only the ones that are actually governing the route.
  for (const [key, row] of dbMap.entries()) {
    const routeKey = row.route_key;
    seenRoutes.add(routeKey);
    const routeDef = ROUTE_DEFINITIONS.find((r) => r.key === routeKey);
    const spec = ADMIN_RATE_LIMITS[routeKey as AdminRateLimitKey];

    // When enabled=false, show the EFFECTIVE values (hardcoded defaults), not the stored values.
    // When enabled=true, show the stored values (what's actually enforced).
    const effectiveLimitCount = spec
      ? (row.enabled ? row.limit_count : spec.limit)
      : row.limit_count;
    const effectiveWindowSeconds = spec
      ? (row.enabled ? row.window_seconds : spec.windowMs / 1000)
      : row.window_seconds;
    const effectiveScope = (row.enabled ? row.scope as RoutePolicyView["scope"] : "ip") as RoutePolicyView["scope"];

    result.push({
      routeKey,
      pattern: routeDef?.pattern ?? `/api/${routeKey}`,
      method: row.method,
      enabled: row.enabled,
      limitCount: effectiveLimitCount,
      windowSeconds: effectiveWindowSeconds,
      scope: effectiveScope,
      category: (row.enabled
        ? (row.category as RoutePolicyView["category"])
        : (routeDef?.category ?? "read") as RoutePolicyView["category"]) as RoutePolicyView["category"],
      notes: row.enabled ? row.notes : routeDef?.notes ?? null,
      // A disabled row is an explicit "use the hardcoded default", not an
      // active override. Reporting it as an override made every seeded row
      // read "Disabled" in the panel even though all of them were running on
      // defaults  -  and left the "Default Only" filter permanently empty.
      hasOverride: row.enabled,
      updatedBy: row.updated_by,
      updatedAt: row.updated_at,
      defaultLimit: spec?.limit ?? row.limit_count,
      defaultWindowSeconds: spec ? spec.windowMs / 1000 : row.window_seconds,
    });
  }

  // Then, emit defaults for routes without any DB override
  for (const [routeKey, spec] of Object.entries(ADMIN_RATE_LIMITS)) {
    if (seenRoutes.has(routeKey)) continue;
    const routeDef = ROUTE_DEFINITIONS.find((r) => r.key === routeKey);
    result.push({
      routeKey,
      pattern: routeDef?.pattern ?? `/api/${routeKey}`,
      method: "*",
      enabled: false,
      limitCount: spec.limit,
      windowSeconds: spec.windowMs / 1000,
      scope: "ip",
      category: (routeDef?.category ?? "read") as RoutePolicyView["category"],
      notes: routeDef?.notes ?? null,
      hasOverride: false,
      updatedBy: null,
      updatedAt: null,
      defaultLimit: spec.limit,
      defaultWindowSeconds: spec.windowMs / 1000,
    });
  }

  return result.sort((a, b) => a.routeKey.localeCompare(b.routeKey));
}

/**
 * Save or update a policy override. Called by the admin management API.
 * Sets enabled=false to remove an override (falls back to hardcoded default).
 */
export async function upsertPolicy(input: UpsertPolicyInput): Promise<{ ok: boolean; error?: string }> {
  // Server-side validation of safety bounds
  const MAX_LIMIT = 100_000;
  const MAX_WINDOW = 86_400; // 24 hours

  if (input.limitCount <= 0 || input.limitCount > MAX_LIMIT) {
    return { ok: false, error: `limit_count must be between 1 and ${MAX_LIMIT}` };
  }
  if (input.windowSeconds <= 0 || input.windowSeconds > MAX_WINDOW) {
    return { ok: false, error: `window_seconds must be between 1 and ${MAX_WINDOW}` };
  }
  // Prevent disabling ALL protection: enabled=false is fine (uses hardcoded default),
  // but limit_count can never be 0 or negative.
  if (!input.enabled) {
    // Allow disabling — the hardcoded default still protects the route.
  }

  const admin = createAdminClient();

  // Upsert the policy
  const { error } = await admin
    .from("admin_rate_limit_policies")
    .upsert({
      route_key: input.routeKey,
      method: input.method,
      enabled: input.enabled,
      limit_count: input.limitCount,
      window_seconds: input.windowSeconds,
      scope: input.scope,
      category: input.category,
      notes: input.notes ?? null,
      updated_by: input.updatedBy,
      updated_at: new Date().toISOString(),
    })
    .select();

  if (error) {
    console.error("[rate-limit-policy] DB write error:", error.message);
    return { ok: false, error: error.message };
  }

  // Invalidate the cache for this route+method
  invalidatePolicyCache(input.routeKey, input.method);

  return { ok: true };
}

/**
 * Delete a policy override entirely (route falls back to hardcoded default).
 */
export async function deletePolicy(routeKey: string, method: string): Promise<{ ok: boolean; error?: string }> {
  const admin = createAdminClient();
  const { error } = await admin
    .from("admin_rate_limit_policies")
    .delete()
    .eq("route_key", routeKey)
    .eq("method", method);

  if (error) {
    console.error("[rate-limit-policy] DB delete error:", error.message);
    return { ok: false, error: error.message };
  }

  invalidatePolicyCache(routeKey, method);
  return { ok: true };
}

/**
 * Invalidate the policy cache for a specific route+method (or all if no args).
 * Called after any admin policy change.
 */
export function invalidatePolicyCache(routeKey?: string, method?: string): void {
  if (routeKey && method) {
    policyCache.delete(cacheKey(routeKey, method));
    // A "*" policy is the fallback for every method-specific lookup, so those
    // entries were resolved THROUGH this row and are now stale too.
    if (method === "*") {
      for (const key of policyCache.keys()) {
        if (key.startsWith(`${routeKey}:`)) {
          policyCache.delete(key);
        }
      }
    }
  } else if (routeKey) {
    // Invalidate all methods for this route
    for (const key of policyCache.keys()) {
      if (key.startsWith(`${routeKey}:`)) {
        policyCache.delete(key);
      }
    }
  } else {
    // Invalidate everything
    policyCache.clear();
  }
}

/**
 * Read the effective policy for a route, for display purposes.
 * Returns both the cached/effective value and the source (db/default).
 */
export async function getPolicyForRoute(routeKey: string, method: string): Promise<EffectivePolicy | null> {
  const resolved = await resolvePolicy(routeKey, method);
  if (!resolved) return null;

  const { scope: resolvedScope, ...spec } = resolved;

  const key = cacheKey(routeKey, method);
  const cached = policyCache.get(key);
  if (cached) {
    return {
      spec,
      enabled: cached.enabled,
      hasDbOverride: cached.enabled,
      scope: cached.scope,
      category: cached.category,
      notes: cached.notes,
      updatedBy: cached.updatedBy,
      updatedAt: cached.updatedAt,
    };
  }

  return {
    spec,
    enabled: true,
    hasDbOverride: false,
    scope: resolvedScope,
    category: "default",
    notes: null,
    updatedBy: null,
    updatedAt: null,
  };
}

export type UpsertPolicyInput = {
  routeKey: string;
  method: string;
  enabled: boolean;
  limitCount: number;
  windowSeconds: number;
  scope: "ip" | "user" | "admin" | "global";
  category: "read" | "write" | "expensive" | "auth" | "sensitive" | "destructive" | "webhook";
  notes?: string | null;
  updatedBy: string;
};

export type EffectivePolicy = {
  spec: RateLimitSpec;
  enabled: boolean;
  hasDbOverride: boolean;
  scope: string;
  category: string;
  notes: string | null;
  updatedBy: string | null;
  updatedAt: string | null;
};

export type RoutePolicyView = {
  routeKey: string;
  method: string;
  enabled: boolean;
  limitCount: number;
  windowSeconds: number;
  scope: "ip" | "user" | "admin" | "global";
  category: "read" | "write" | "expensive" | "auth" | "sensitive" | "destructive" | "webhook";
  notes: string | null;
  hasOverride: boolean;
  updatedBy: string | null;
  updatedAt: string | null;
  defaultLimit: number;
  defaultWindowSeconds: number;
  pattern: string;
};
