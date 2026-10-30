import { NextRequest, NextResponse } from "next/server";
import { adminError } from "@/lib/api-error";
import { logAdminAction } from "@/lib/audit";
import { requireAdminWithRateLimit } from "@/lib/session";
import { listAllPolicies, upsertPolicy, deletePolicy } from "@/lib/rate-limit-policy";
import { ROUTE_DEFINITIONS } from "@/lib/rate-limit-config";
import type { AdminRateLimitKey } from "@/lib/rate-limit-config";

const VALID_SCOPES = ["ip", "user", "admin", "global"] as const;
const VALID_CATEGORIES = ["read", "write", "expensive", "auth", "sensitive", "destructive", "webhook"] as const;

function isValidScope(s: string): s is typeof VALID_SCOPES[number] {
  return VALID_SCOPES.includes(s as any);
}

function isValidCategory(c: string): c is typeof VALID_CATEGORIES[number] {
  return VALID_CATEGORIES.includes(c as any);
}

export async function GET(request: NextRequest) {
  const auth = await requireAdminWithRateLimit(request);
  if ("error" in auth) return auth.error;

  const policies = await listAllPolicies();
  return NextResponse.json({ policies });
}

export async function POST(request: NextRequest) {
  const auth = await requireAdminWithRateLimit(request);
  if ("error" in auth) return auth.error;

  const body = await request.json().catch(() => null);
  if (!body) return adminError(request, "Request body is required", 400);

  const routeKey: string = String(body.routeKey ?? "");
  const method: string = String(body.method ?? "*");
  const enabled: boolean = Boolean(body.enabled);
  const limitCount: number = Number(body.limitCount);
  const windowSeconds: number = Number(body.windowSeconds);
  const scope: string = String(body.scope ?? "admin");
  const category: string = String(body.category ?? "read");
  const notes: string | null = body.notes ?? null;

  // Validate route key is known
  const validRouteKey = ROUTE_DEFINITIONS.some((r) => r.key === routeKey);
  if (!validRouteKey) return adminError(request, `Unknown route key: ${routeKey}`, 400);

  // Validate scope
  if (!isValidScope(scope)) return adminError(request, `Invalid scope: ${scope}`, 400);

  // Validate category
  if (!isValidCategory(category)) return adminError(request, `Invalid category: ${category}`, 400);

  const result = await upsertPolicy({
    routeKey,
    method,
    enabled,
    limitCount,
    windowSeconds,
    scope,
    category,
    notes,
    updatedBy: auth.user.id,
  });

  if (!result.ok) return adminError(request, result.error ?? "Failed to save policy", 400);

  await logAdminAction({
    action: enabled ? "rate-limit.policy.upsert" : "rate-limit.policy.disable",
    resourceType: "admin_rate_limit_policies",
    resourceId: routeKey,
    after: { routeKey, method, enabled, limitCount, windowSeconds, scope, category, notes },
    request,
  });

  return NextResponse.json({ ok: true });
}

export async function DELETE(request: NextRequest) {
  const auth = await requireAdminWithRateLimit(request);
  if ("error" in auth) return auth.error;

  const { searchParams } = new URL(request.url);
  const routeKey = searchParams.get("routeKey");
  const method = searchParams.get("method") ?? "*";

  if (!routeKey) return adminError(request, "routeKey query param is required", 400);

  const result = await deletePolicy(routeKey, method);
  if (!result.ok) return adminError(request, result.error ?? "Failed to delete policy", 400);

  await logAdminAction({
    action: "rate-limit.policy.delete",
    resourceType: "admin_rate_limit_policies",
    resourceId: routeKey,
    after: { routeKey, method },
    request,
  });

  return NextResponse.json({ ok: true });
}
