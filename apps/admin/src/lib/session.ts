import "server-only";
import { cache } from "react";
import { createClient } from "@/lib/supabase/server";
import { createAdminClient } from "@/lib/supabase/admin";
import { cookies } from "next/headers";
import { NextResponse } from "next/server";
import { ipKey } from "./rate-limit";
import { createRateLimitStore } from "./rate-limit-store";
import { readMfaCookie } from "./mfa-session";

const IDLE_COOKIE = "gn_admin_last_active";

const RATE_LIMIT_WINDOW_MS = 60_000;
// Generous per-IP ceiling for a human operator browsing the panel (a dashboard
// view fires several GETs at once plus the 30s health auto-refresh). The
// tighter 120/min edge-proxy limit in proxy.ts is the real backstop, and login
// has its own stricter limits (adminLoginRateLimit). This only catches abuse.
const RATE_LIMIT_MAX_REQUESTS = 300;
// Shared store (Upstash Redis when configured, memory otherwise) so limits
// hold across serverless instances and restarts instead of dying per-instance.
const rateLimitStore = createRateLimitStore();

export async function rateLimitResponse(retryAfterMs: number): Promise<Response> {
  const retryAfter = Math.max(1, Math.ceil(retryAfterMs / 1000));
  return NextResponse.json(
    { error: "Too many requests" },
    { status: 429, headers: { "Retry-After": String(retryAfter) } }
  );
}

// Paths that must never be blocked by the route-level guard: they either run
// before auth exists (login, callback, MFA) or are the bootstrap unlock. Login
// already enforces its own stricter limits via adminLoginRateLimit.
const AUTH_BOOTSTRAP_PREFIXES = ["/api/auth", "/api/mfa", "/api/gate", "/api/login", "/api/security-events"];

export async function rateLimitGuard(request?: Request): Promise<Response | null> {
  if (!request) return null;
  const pathname = new URL(request.url).pathname;
  if (AUTH_BOOTSTRAP_PREFIXES.some((p) => pathname.startsWith(p))) return null;
  // Same helper proxy.ts uses, so the route guard and the edge backstop cannot
  // disagree about who the caller is  -  the leftmost XFF hop is client-controlled.
  // Unresolvable headers coalesce into one "unknown" bucket rather than no limit.
  const ip = ipKey(request);
  const res = await rateLimitStore.consume(`admin-api:${ip}`, RATE_LIMIT_MAX_REQUESTS, RATE_LIMIT_WINDOW_MS);
  if (!res.ok) return rateLimitResponse(res.retryAfterMs ?? RATE_LIMIT_WINDOW_MS);
  return null;
}

// Secret-link gate cookie (value is an HMAC ticket, never the raw key).
export const GATE_COOKIE = "gn_admin_gate";

export async function clearGateTicket(): Promise<void> {
  (await cookies()).delete(GATE_COOKIE);
}

export type CurrentUser = {
  id: string;
  email: string;
  name: string | null;
  username: string;
  image: string | null;
  isVerified: boolean;
};

export type CurrentUserWithAuth = CurrentUser & {
  // react-doctor-disable-next-line supabase-client-owned-authz-field  -  server-only: role is read from DB
  role: string;
  // react-doctor-disable-next-line supabase-client-owned-authz-field  -  server-only: isAdmin is read from DB
  isAdmin: boolean;
  totpEnabled: boolean;
  totpSecret: string | null;
};

export const getCurrentUser = cache(async function getCurrentUser(): Promise<CurrentUserWithAuth | null> {
  try {
    const supabase = await createClient();
    const {
      data: { user: authUser },
      error: authErr,
    } = await supabase.auth.getUser();
    if (authErr || !authUser?.email) return null;

    // One service-role read serves both the profile row (get_my_auth_profile
    // is exactly `WHERE id = auth.uid()`, no extra filtering) and the two TOTP
    // columns that RPC does not return. The panel used to read the same User
    // row twice  -  once through the RPC in parallel with getUser, once for the
    // TOTP columns  -  in two serial phases (PERF-015).
    const { data: row, error } = await createAdminClient()
      .from("User")
      .select("id, email, username, name, image, role, isAdmin, isVerified, totpEnabled, totpSecret")
      .eq("id", authUser.id)
      .maybeSingle();
    if (error) throw error;
    if (!row) return null;
    return {
      ...(row as unknown as CurrentUserWithAuth),
      totpEnabled: row.totpEnabled ?? false,
      totpSecret: row.totpSecret ?? null,
    };
  } catch (err) {
    console.error("[getCurrentUser]", err);
    throw err;
  }
});

export async function requireAuth(): Promise<CurrentUserWithAuth> {
  const user = await getCurrentUser();
  if (!user) throw new Error("Unauthorized");
  return user;
}

export async function requireAdmin(): Promise<CurrentUserWithAuth> {
  const user = await requireAuth();
  if (!user.isAdmin && user.role !== "ADMIN") throw new Error("Forbidden");

  // Defense-in-depth: the Edge proxy (proxy.ts) enforces MFA and idle timeout,
  // but every API route handler must independently verify them so that MFA cannot
  // be silently absent if the proxy is bypassed or a new route is added without
  // proxy coverage.
  if (user.totpEnabled) {
    const mfaUserId = await readMfaCookie();
    if (mfaUserId !== user.id) throw new Error("MFA_REQUIRED");
  }

  // Idle timeout: reject sessions idle past ADMIN_IDLE_TIMEOUT_SECONDS.
  const idleMs = Number.parseInt(process.env.ADMIN_IDLE_TIMEOUT_SECONDS ?? "28800", 10) || 28800;
  const idleMsTotal = idleMs * 1000;
  const lastActiveCookie = (await cookies()).get(IDLE_COOKIE)?.value;
  const lastActive = lastActiveCookie ? Number(lastActiveCookie) : 0;
  const now = Date.now();
  if (lastActive && now - lastActive > idleMsTotal) {
    // Session expired from inactivity  -  clear auth state.
    const store = await cookies();
    for (const c of await store.getAll()) {
      if (c.name.startsWith("sb-") || c.name.includes("gn_admin")) store.delete(c.name);
    }
    store.delete(IDLE_COOKIE);
    throw new Error("SESSION_IDLE_TIMEOUT");
  }

  return user;
}

// Server-side admin guard for API routes.
// The page-side equivalent lives in `lib/routes.ts` (requireAdmin). Both read
// role/isAdmin from the database (single source of truth)  -  keep them in sync
// if you change the authorization model.
export async function requireAdminOrResponse(request?: Request): Promise<
  { user: CurrentUserWithAuth } | { error: Response }
> {
  const [limited, authResult] = await Promise.all([
    rateLimitGuard(request),
    requireAdmin().then(
      (user) => ({ user }),
      (err) => ({ err })
    ),
  ]);
  if (limited) return { error: limited };

  if ("err" in authResult) {
    const msg = authResult.err instanceof Error ? authResult.err.message : "";
    if (msg === "Unauthorized") {
      return { error: NextResponse.json({ error: "Unauthorized" }, { status: 401 }) };
    }
    if (msg === "MFA_REQUIRED") {
      return { error: NextResponse.json({ error: "MFA required", code: "MFA_REQUIRED" }, { status: 401 }) };
    }
    if (msg === "SESSION_IDLE_TIMEOUT") {
      return { error: NextResponse.json({ error: "Session expired", code: "SESSION_IDLE_TIMEOUT" }, { status: 401 }) };
    }
    return { error: NextResponse.json({ error: "Forbidden" }, { status: 403 }) };
  }
  return { user: authResult.user };
}