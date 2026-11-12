import { NextRequest, NextResponse } from "next/server";
import { adminError } from "@/lib/api-error";
import { logAdminAction } from "@/lib/audit";
import { requireAdminWithRateLimit } from "@/lib/session";
import { createAdminClient } from "@/lib/supabase/admin";
import {
  deletePolicy,
  getExactPolicyRow,
  listAllPolicies,
  policySummary,
  upsertPolicy,
  validatePolicyInput,
  type PolicyFilter,
} from "@/lib/rate-limit-policy";
import {
  RATE_LIMIT_APPS,
  RATE_LIMIT_CATEGORIES,
  registrySummary,
  type RateLimitApp,
  type RateLimitScope,
  type RouteCategory,
} from "@/lib/rate-limit-registry";

/**
 * Rate-limit policy management API.
 *
 * GET    /api/admin-rate-limits?app=main|admin|all&method=GET&category=read&q=...
 * POST   /api/admin-rate-limits   { app, routeKey, method, enabled, limitCount,
 *                                   windowSeconds, scope, category, notes }
 * DELETE /api/admin-rate-limits?app=main&routeKey=me&method=GET
 *
 * Every request goes through `requireAdminWithRateLimit`, which enforces the
 * admin session, MFA, idle timeout and this route's own policy. Reads/writes
 * use the service-role client server-side only; the tables are deny-all under
 * RLS, so no anon/authenticated client can read or mutate them.
 */

function parseApp(value: string | null): RateLimitApp | "all" {
  if (value === "main" || value === "admin") return value;
  return "all";
}

function parseStatus(value: string | null): PolicyFilter["status"] {
  if (value === "override" || value === "default" || value === "orphaned") return value;
  return "all";
}

export async function GET(request: NextRequest) {
  const auth = await requireAdminWithRateLimit(request);
  if ("error" in auth) return auth.error;

  const { searchParams } = new URL(request.url);
  const filter: PolicyFilter = {
    app: parseApp(searchParams.get("app")),
    method: searchParams.get("method") ?? "all",
    category: searchParams.get("category") ?? "all",
    q: searchParams.get("q") ?? undefined,
    status: parseStatus(searchParams.get("status")),
  };

  const policies = await listAllPolicies(filter);
  return NextResponse.json({
    policies,
    summary: policySummary(policies),
    registry: registrySummary(),
    filters: {
      apps: RATE_LIMIT_APPS,
      methods: ["all", "GET", "POST", "PATCH", "DELETE", "PUT", "*"],
      categories: RATE_LIMIT_CATEGORIES,
      statuses: ["all", "override", "default", "orphaned"],
    },
  });
}

async function isSuperAdmin(authUserId: string): Promise<boolean> {
  const { data: caller } = await createAdminClient()
    .from("User")
    .select("admin_role")
    .eq("id", authUserId)
    .maybeSingle();
  return caller?.admin_role === "SUPER_ADMIN";
}

export async function POST(request: NextRequest) {
  const auth = await requireAdminWithRateLimit(request);
  if ("error" in auth) return auth.error;

  const body = await request.json().catch(() => null);
  if (!body) return adminError(request, "Request body is required", 400);

  const app = String(body.app ?? "admin");
  const routeKey = String(body.routeKey ?? "");
  const method = String(body.method ?? "*").toUpperCase();
  const enabled = Boolean(body.enabled);
  const limitCount = Number(body.limitCount);
  const windowSeconds = Number(body.windowSeconds);
  const scope = String(body.scope ?? "admin");
  const category = String(body.category ?? "read");
  const notes = body.notes === undefined ? null : body.notes === null ? null : String(body.notes);

  if (app !== "main" && app !== "admin") {
    return adminError(request, "app must be 'main' or 'admin'", 400);
  }

  // SEC-2: main-app policies are platform-wide security controls. Only
  // SUPER_ADMIN may change them; regular admins can manage admin-app policies.
  if (app === "main" && !(await isSuperAdmin(auth.user.id))) {
    return adminError(request, "Only super admins can modify main-app rate limit policies", 403);
  }

  const input = {
    app: app as RateLimitApp,
    routeKey,
    method,
    enabled,
    limitCount,
    windowSeconds,
    scope: scope as RateLimitScope,
    category: category as RouteCategory,
    notes,
    updatedBy: auth.user.id,
  };

  const validation = validatePolicyInput(input);
  if (!validation.ok) return adminError(request, validation.error, 400);

  // Snapshot the exact row before writing so the audit trail records a real
  // old value instead of only the new one.
  const before = await getExactPolicyRow(app as RateLimitApp, routeKey, method);

  const result = await upsertPolicy(input);
  if (!result.ok) return adminError(request, result.error ?? "Failed to save policy", 400);

  const table = app === "main" ? "main_rate_limit_policies" : "admin_rate_limit_policies";
  await logAdminAction({
    action: enabled ? "rate-limit.policy.upsert" : "rate-limit.policy.disable",
    resourceType: table,
    resourceId: `${app}:${routeKey}:${method}`,
    before: before ?? undefined,
    after: {
      app,
      routeKey,
      method,
      enabled,
      limitCount: Math.floor(limitCount),
      windowSeconds: Math.floor(windowSeconds),
      scope,
      category,
      notes,
    },
    request,
  });

  return NextResponse.json({ ok: true, app, routeKey, method });
}

export async function DELETE(request: NextRequest) {
  const auth = await requireAdminWithRateLimit(request);
  if ("error" in auth) return auth.error;

  const { searchParams } = new URL(request.url);
  const app = searchParams.get("app") ?? "admin";
  const routeKey = searchParams.get("routeKey");
  const method = (searchParams.get("method") ?? "*").toUpperCase();

  if (app !== "main" && app !== "admin") {
    return adminError(request, "app must be 'main' or 'admin'", 400);
  }
  if (!routeKey) return adminError(request, "routeKey query param is required", 400);

  // SEC-2: same guard as POST - main-app policies are SUPER_ADMIN-only.
  if (app === "main" && !(await isSuperAdmin(auth.user.id))) {
    return adminError(request, "Only super admins can modify main-app rate limit policies", 403);
  }

  const before = await getExactPolicyRow(app as RateLimitApp, routeKey, method);

  const result = await deletePolicy(app as RateLimitApp, routeKey, method);
  if (!result.ok) return adminError(request, result.error ?? "Failed to delete policy", 400);

  const table = app === "main" ? "main_rate_limit_policies" : "admin_rate_limit_policies";
  await logAdminAction({
    action: "rate-limit.policy.delete",
    resourceType: table,
    resourceId: `${app}:${routeKey}:${method}`,
    before: before ?? undefined,
    after: { app, routeKey, method, deleted: true },
    request,
  });

  return NextResponse.json({ ok: true, app, routeKey, method });
}
