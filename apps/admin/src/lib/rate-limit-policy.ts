import "server-only";
import { createAdminClient } from "@/lib/supabase/admin";
import type { RateLimitEnforcement, RateLimitSpec } from "./rate-limit";
import {
  ROUTE_DEFINITIONS,
  definitionsForKey,
  effectiveMethod,
  findDefinition,
  isAdminPolicyCategory,
  methodsForPattern,
  type RateLimitApp,
  type RateLimitScope,
  type RouteAuth,
  type RouteCategory,
} from "./rate-limit-registry";

/**
 * Runtime-editable rate-limit policy loader for BOTH applications.
 *
 * Admin enforcement (`resolvePolicy`) reads `admin_rate_limit_policies`.
 * The admin console (`listAllPolicies`, `upsertPolicy`, `deletePolicy`) also
 * manages `main_rate_limit_policies`, which the main app's middleware reads
 * independently.
 *
 * Every route has a hardcoded default in the shared registry. A DB row can
 * override it; a disabled row means "use the hardcoded default". The loader
 * caches resolved admin policies for 30 seconds and always falls back to the
 * registry default on a DB error — protection is never silently removed.
 */

const CACHE_TTL_MS = 30_000;

const TABLES: Record<RateLimitApp, string> = {
  main: "main_rate_limit_policies",
  admin: "admin_rate_limit_policies",
};

const missingTableWarned = new Set<string>();

export type PolicyRow = {
  app: RateLimitApp;
  route_key: string;
  method: string;
  enabled: boolean;
  limit_count: number;
  window_seconds: number;
  scope: RateLimitScope;
  category: RouteCategory;
  notes: string | null;
  updated_by: string | null;
  updated_at: string | null;
};

type CacheEntry = {
  policy: RateLimitEnforcement | null;
  expiresAt: number;
};

const policyCache = new Map<string, CacheEntry>();

function cacheKey(routeKey: string, method: string): string {
  return `${routeKey}:${method.toUpperCase()}`;
}

function validScope(value: unknown): value is RateLimitScope {
  return value === "ip" || value === "user" || value === "admin" || value === "global";
}

function toPolicy(row: PolicyRow): RateLimitEnforcement | null {
  if (!row.enabled) return null;
  if (!Number.isFinite(row.limit_count) || row.limit_count <= 0) return null;
  if (!Number.isFinite(row.window_seconds) || row.window_seconds <= 0) return null;
  return {
    limit: Math.floor(row.limit_count),
    windowMs: Math.floor(row.window_seconds) * 1000,
    scope: validScope(row.scope) ? row.scope : "ip",
  };
}

function hardcodedDefault(
  app: RateLimitApp,
  routeKey: string,
  method: string
): RateLimitEnforcement | null {
  const definition = findDefinition(app, routeKey, method);
  if (!definition) return null;
  return {
    limit: definition.default.limit,
    windowMs: definition.default.windowMs,
    scope: definition.default.scope,
  };
}

function normalizeRow(app: RateLimitApp, raw: Record<string, unknown>): PolicyRow {
  return {
    app,
    route_key: String(raw.route_key ?? ""),
    method: String(raw.method ?? "*"),
    enabled: raw.enabled === true,
    limit_count: Number(raw.limit_count ?? 0),
    window_seconds: Number(raw.window_seconds ?? 0),
    scope: validScope(raw.scope) ? raw.scope : "ip",
    category: String(raw.category ?? "read") as RouteCategory,
    notes: (raw.notes as string | null) ?? null,
    updated_by: (raw.updated_by as string | null) ?? null,
    updated_at: (raw.updated_at as string | null) ?? null,
  };
}

async function fetchRows(app: RateLimitApp, routeKey?: string): Promise<PolicyRow[]> {
  const admin = createAdminClient();
  let query = admin.from(TABLES[app] as never).select("*");
  if (routeKey) query = query.eq("route_key", routeKey);
  const { data, error } = await query;
  if (error) {
    if (!missingTableWarned.has(app)) {
      missingTableWarned.add(app);
      console.error(`[rate-limit-policy] ${TABLES[app]} read error:`, error.message);
    }
    return [];
  }
  return (data ?? []).map((row) => normalizeRow(app, row as Record<string, unknown>));
}

/**
 * Resolve the effective admin policy for a route + method.
 * Admin enforcement calls this from `requireAdminWithRateLimit`.
 */
export async function resolvePolicy(
  routeKey: string,
  method: string
): Promise<RateLimitEnforcement | null> {
  const upper = effectiveMethod(method);
  const key = cacheKey(routeKey, upper);
  const cached = policyCache.get(key);
  if (cached && cached.expiresAt > Date.now()) return cached.policy;

  const fallback = hardcodedDefault("admin", routeKey, upper);
  const rows = await fetchRows("admin", routeKey);
  const exact = rows.find((r) => r.method.toUpperCase() === upper);
  const wildcard = rows.find((r) => r.method === "*");
  const row = exact ?? wildcard;
  const policy = (row ? toPolicy(row) : null) ?? fallback;

  policyCache.set(key, { policy, expiresAt: Date.now() + CACHE_TTL_MS });
  return policy;
}

/** Read one DB row for audit/preview. Exact method wins over `*`. */
export async function getPolicyRow(
  app: RateLimitApp,
  routeKey: string,
  method: string
): Promise<PolicyRow | null> {
  const upper = method.toUpperCase();
  const rows = await fetchRows(app, routeKey);
  const exact = rows.find((r) => r.method.toUpperCase() === upper);
  const wildcard = rows.find((r) => r.method === "*");
  return exact ?? wildcard ?? null;
}

/**
 * Read the row for exactly (route_key, method) — no wildcard fallback.
 * Used for audit "before" snapshots so editing GET does not record the `*`
 * row as if it were being overwritten.
 */
export async function getExactPolicyRow(
  app: RateLimitApp,
  routeKey: string,
  method: string
): Promise<PolicyRow | null> {
  const upper = method.toUpperCase();
  const rows = await fetchRows(app, routeKey);
  return rows.find((r) => r.method.toUpperCase() === upper) ?? null;
}

/* -------------------------------------------------------------------------- */
/* Console listing                                                            */
/* -------------------------------------------------------------------------- */

export type PolicyFilter = {
  app?: RateLimitApp | "all";
  method?: string | "all";
  category?: string | "all";
  q?: string;
  status?: "all" | "override" | "default" | "orphaned";
};

export type RoutePolicyView = {
  app: RateLimitApp;
  routeKey: string;
  pattern: string;
  method: string;
  methods: string[];
  auth: RouteAuth | null;
  enabled: boolean;
  limitCount: number;
  windowSeconds: number;
  scope: RateLimitScope;
  category: RouteCategory;
  notes: string | null;
  hasOverride: boolean;
  overrideMethod: string | null;
  source: "override" | "default" | "orphaned";
  orphaned: boolean;
  defaultLimit: number;
  defaultWindowSeconds: number;
  defaultScope: RateLimitScope;
  updatedBy: string | null;
  updatedAt: string | null;
};

function matchesFilter(view: RoutePolicyView, filter: PolicyFilter): boolean {
  if (filter.method && filter.method !== "all" && view.method !== filter.method) return false;
  if (filter.category && filter.category !== "all" && view.category !== filter.category) return false;
  if (filter.status === "override" && !view.hasOverride) return false;
  if (filter.status === "default" && view.hasOverride) return false;
  if (filter.status === "orphaned" && !view.orphaned) return false;
  if (filter.q) {
    const q = filter.q.toLowerCase();
    if (
      !view.routeKey.toLowerCase().includes(q) &&
      !view.pattern.toLowerCase().includes(q) &&
      !(view.notes ?? "").toLowerCase().includes(q)
    ) {
      return false;
    }
  }
  return true;
}

/**
 * Complete, method-aware view of every registered route for the selected
 * app(s), plus orphaned DB rows whose key no longer exists in the registry.
 */
export async function listAllPolicies(filter: PolicyFilter = {}): Promise<RoutePolicyView[]> {
  const apps: RateLimitApp[] =
    filter.app && filter.app !== "all" ? [filter.app] : ["main", "admin"];

  const rowsByApp = await Promise.all(apps.map((app) => fetchRows(app)));
  const result: RoutePolicyView[] = [];

  for (let i = 0; i < apps.length; i++) {
    const app = apps[i]!;
    const rows = rowsByApp[i] ?? [];
    const byKey = new Map<string, PolicyRow[]>();
    for (const row of rows) {
      const list = byKey.get(row.route_key) ?? [];
      list.push(row);
      byKey.set(row.route_key, list);
    }

    for (const definition of ROUTE_DEFINITIONS) {
      if (definition.app !== app) continue;
      const keyRows = byKey.get(definition.key) ?? [];
      const exact = keyRows.find(
        (r) => r.method.toUpperCase() === definition.method.toUpperCase()
      );
      const wildcard = keyRows.find((r) => r.method === "*");
      const row = exact ?? wildcard;
      const effective = (row ? toPolicy(row) : null) ?? definition.default;
      const hasOverride = Boolean(row?.enabled);

      result.push({
        app,
        routeKey: definition.key,
        pattern: definition.pattern,
        method: definition.method,
        methods: methodsForPattern(app, definition.pattern),
        auth: definition.auth,
        enabled: Boolean(row?.enabled),
        limitCount: effective.limit,
        windowSeconds: Math.round(effective.windowMs / 1000),
        scope: effective.scope,
        category: hasOverride ? row!.category : definition.category,
        notes: hasOverride ? row!.notes : definition.notes,
        hasOverride,
        overrideMethod: row?.method ?? null,
        source: hasOverride ? "override" : "default",
        orphaned: false,
        defaultLimit: definition.default.limit,
        defaultWindowSeconds: Math.round(definition.default.windowMs / 1000),
        defaultScope: definition.default.scope,
        updatedBy: row?.updated_by ?? null,
        updatedAt: row?.updated_at ?? null,
      });
    }

    // Orphaned rows: a policy exists for a key/method the registry no longer
    // defines. Surface them instead of silently hiding them. A wildcard row is
    // valid for any registered key; a method the route does not expose is not.
    const appDefinitions = ROUTE_DEFINITIONS.filter((d) => d.app === app);
    const known = new Set(appDefinitions.map((d) => `${d.key}:${d.method}`));
    const knownKeys = new Set(appDefinitions.map((d) => d.key));
    for (const row of rows) {
      const covered =
        known.has(`${row.route_key}:${row.method}`) ||
        (knownKeys.has(row.route_key) &&
          (row.method === "*" || known.has(`${row.route_key}:*`)));
      if (covered) continue;
      const effective = toPolicy(row) ?? { limit: row.limit_count, windowMs: row.window_seconds * 1000, scope: row.scope };
      result.push({
        app,
        routeKey: row.route_key,
        pattern: `(unknown: ${row.route_key})`,
        method: row.method,
        methods: [],
        auth: null,
        enabled: row.enabled,
        limitCount: effective.limit,
        windowSeconds: Math.round(effective.windowMs / 1000),
        scope: effective.scope,
        category: row.category,
        notes: row.notes,
        hasOverride: row.enabled,
        overrideMethod: row.method,
        source: "orphaned",
        orphaned: true,
        defaultLimit: row.limit_count,
        defaultWindowSeconds: row.window_seconds,
        defaultScope: row.scope,
        updatedBy: row.updated_by,
        updatedAt: row.updated_at,
      });
    }
  }

  return result
    .filter((view) => matchesFilter(view, filter))
    .sort((a, b) => {
      if (a.app !== b.app) return a.app === "main" ? -1 : 1;
      const byKey = a.routeKey.localeCompare(b.routeKey);
      if (byKey !== 0) return byKey;
      return a.method.localeCompare(b.method);
    });
}

/* -------------------------------------------------------------------------- */
/* Writes                                                                     */
/* -------------------------------------------------------------------------- */

export type UpsertPolicyInput = {
  app: RateLimitApp;
  routeKey: string;
  method: string;
  enabled: boolean;
  limitCount: number;
  windowSeconds: number;
  scope: RateLimitScope;
  category: RouteCategory;
  notes?: string | null;
  updatedBy: string;
};

export function validatePolicyInput(
  input: UpsertPolicyInput
): { ok: true } | { ok: false; error: string } {
  if (input.app !== "main" && input.app !== "admin") {
    return { ok: false, error: "app must be 'main' or 'admin'" };
  }
  const definitions = definitionsForKey(input.app, input.routeKey);
  if (definitions.length === 0) {
    return { ok: false, error: `Unknown route key for ${input.app}: ${input.routeKey}` };
  }
  const method = input.method.toUpperCase();
  if (method !== "*" && !definitions.some((d) => d.method === method)) {
    return {
      ok: false,
      error: `Method ${input.method} is not registered for ${input.routeKey}`,
    };
  }
  if (!validScope(input.scope)) {
    return { ok: false, error: `Invalid scope: ${input.scope}` };
  }
  if (!Number.isFinite(input.limitCount) || input.limitCount <= 0 || input.limitCount > 100_000) {
    return { ok: false, error: "limitCount must be between 1 and 100000" };
  }
  if (
    !Number.isFinite(input.windowSeconds) ||
    input.windowSeconds <= 0 ||
    input.windowSeconds > 86_400
  ) {
    return { ok: false, error: "windowSeconds must be between 1 and 86400" };
  }
  if (input.app === "admin" && !isAdminPolicyCategory(input.category)) {
    return { ok: false, error: `Invalid admin category: ${input.category}` };
  }
  return { ok: true };
}

export async function upsertPolicy(input: UpsertPolicyInput): Promise<{ ok: boolean; error?: string }> {
  const validation = validatePolicyInput(input);
  if (!validation.ok) return validation;

  const admin = createAdminClient();
  const payload = {
    route_key: input.routeKey,
    method: input.method.toUpperCase(),
    enabled: input.enabled,
    limit_count: Math.floor(input.limitCount),
    window_seconds: Math.floor(input.windowSeconds),
    scope: input.scope,
    category: input.category,
    notes: input.notes ?? null,
    updated_by: input.updatedBy,
    updated_at: new Date().toISOString(),
  };

  // Branch per table so each write is typed against its own schema. A shared
  // `as never` table lookup erased the payload type and hid real mistakes.
  const { error } =
    input.app === "main"
      ? await admin
          .from("main_rate_limit_policies")
          .upsert(payload, { onConflict: "route_key,method" })
      : await admin
          .from("admin_rate_limit_policies")
          .upsert(payload, { onConflict: "route_key,method" });

  if (error) {
    console.error("[rate-limit-policy] DB write error:", error.message);
    return { ok: false, error: error.message };
  }

  invalidatePolicyCache(input.routeKey, input.method);
  return { ok: true };
}

export async function deletePolicy(
  app: RateLimitApp,
  routeKey: string,
  method: string
): Promise<{ ok: boolean; error?: string }> {
  const admin = createAdminClient();
  const { error } =
    app === "main"
      ? await admin
          .from("main_rate_limit_policies")
          .delete()
          .eq("route_key", routeKey)
          .eq("method", method.toUpperCase())
      : await admin
          .from("admin_rate_limit_policies")
          .delete()
          .eq("route_key", routeKey)
          .eq("method", method.toUpperCase());

  if (error) {
    console.error("[rate-limit-policy] DB delete error:", error.message);
    return { ok: false, error: error.message };
  }

  invalidatePolicyCache(routeKey, method);
  return { ok: true };
}

/** Invalidate the ADMIN enforcement cache (the main app has its own 30s TTL). */
export function invalidatePolicyCache(routeKey?: string, method?: string): void {
  if (!routeKey) {
    policyCache.clear();
    return;
  }
  if (method) {
    policyCache.delete(cacheKey(routeKey, method));
    if (method === "*") {
      for (const key of policyCache.keys()) {
        if (key.startsWith(`${routeKey}:`)) policyCache.delete(key);
      }
    }
    return;
  }
  for (const key of policyCache.keys()) {
    if (key.startsWith(`${routeKey}:`)) policyCache.delete(key);
  }
}

/* -------------------------------------------------------------------------- */
/* Display helpers                                                            */
/* -------------------------------------------------------------------------- */

export type EffectivePolicy = {
  spec: RateLimitSpec;
  enabled: boolean;
  hasDbOverride: boolean;
  scope: RateLimitScope;
  category: RouteCategory;
  notes: string | null;
  updatedBy: string | null;
  updatedAt: string | null;
};

/** Effective admin policy for one route, for the console's preview. */
export async function getPolicyForRoute(
  routeKey: string,
  method: string
): Promise<EffectivePolicy | null> {
  const resolved = await resolvePolicy(routeKey, method);
  if (!resolved) return null;
  const row = await getPolicyRow("admin", routeKey, method);
  const definition = findDefinition("admin", routeKey, method);

  return {
    spec: { limit: resolved.limit, windowMs: resolved.windowMs },
    enabled: Boolean(row?.enabled),
    hasDbOverride: Boolean(row?.enabled),
    scope: resolved.scope,
    category: (row?.enabled ? row.category : definition?.category ?? "read") as RouteCategory,
    notes: row?.enabled ? row.notes : definition?.notes ?? null,
    updatedBy: row?.updated_by ?? null,
    updatedAt: row?.updated_at ?? null,
  };
}

/** Summary for the console header. */
export function policySummary(views: RoutePolicyView[]): {
  total: number;
  overridden: number;
  usingDefault: number;
  orphaned: number;
  main: number;
  admin: number;
} {
  return {
    total: views.length,
    overridden: views.filter((v) => v.hasOverride).length,
    usingDefault: views.filter((v) => !v.hasOverride && !v.orphaned).length,
    orphaned: views.filter((v) => v.orphaned).length,
    main: views.filter((v) => v.app === "main").length,
    admin: views.filter((v) => v.app === "admin").length,
  };
}
