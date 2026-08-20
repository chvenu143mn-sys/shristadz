import { NextResponse, type NextRequest } from "next/server";
import { ipKey, rateLimit, rateLimitedResponse } from "@/lib/rate-limit";
import { logSecurityEvent } from "@/lib/security-log";

const PROXY = { limit: 300, windowMs: 60_000 } as const;
const MAINTENANCE_CACHE_MS = 30_000;

let maintenanceCache: { enabled: boolean; at: number } | null = null;

async function maintenanceEnabled(): Promise<boolean> {
  if (process.env.MAINTENANCE_MODE === "true") return true;
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const serviceKey = process.env.SUPABASE_SERVICE_ROLE_KEY;
  if (!url || !serviceKey) return false;
  if (maintenanceCache && Date.now() - maintenanceCache.at < MAINTENANCE_CACHE_MS) {
    return maintenanceCache.enabled;
  }
  try {
    const res = await fetch(`${url}/rest/v1/AppSetting?key=eq.maintenance_mode&select=value`, {
      headers: { apikey: serviceKey, Authorization: `Bearer ${serviceKey}` },
      cache: "no-store",
      signal: AbortSignal.timeout(3000),
    });
    if (!res.ok) {
      maintenanceCache = { enabled: false, at: Date.now() };
      return false;
    }
    const rows = (await res.json()) as Array<{ value?: unknown }>;
    const enabled = rows.some((r) => r.value === true || r.value === "true");
    maintenanceCache = { enabled, at: Date.now() };
    return enabled;
  } catch {
    maintenanceCache = { enabled: false, at: Date.now() };
    return false;
  }
}

// The API is same-origin. Explicitly deny cross-origin calls unless the origin
// is on the allowlist (CORS_ALLOWED_ORIGINS) — no default `*` is ever emitted.
function allowedOrigin(request: NextRequest): boolean {
  const origin = request.headers.get("origin");
  if (!origin) return true;
  const host = request.headers.get("host");
  if (host && (origin === `https://${host}` || origin === `http://${host}`)) return true;
  const allowlist = process.env.CORS_ALLOWED_ORIGINS?.split(",").map((s) => s.trim()).filter(Boolean) ?? [];
  return allowlist.some((o) => origin === o || origin === `${o}/`);
}

export async function proxy(request: NextRequest) {
  if (request.method === "OPTIONS") {
    if (!allowedOrigin(request)) {
      return new NextResponse(null, { status: 403 });
    }
    return NextResponse.next();
  }

  const { pathname } = request.nextUrl;

  if (pathname.startsWith("/api/")) {
    if (!allowedOrigin(request)) {
      return NextResponse.json(
        { error: { code: "FORBIDDEN_ORIGIN", message: "Cross-origin requests are not allowed" } },
        { status: 403 }
      );
    }
    if (await maintenanceEnabled()) {
      return NextResponse.json(
        { error: { code: "MAINTENANCE", message: "Getnayi is temporarily unavailable" } },
        { status: 503, headers: { "Retry-After": "3600" } }
      );
    }
  }

  const key = ipKey(request);
  const result = await rateLimit({ key: `proxy:${key}`, ...PROXY });
  if (!result.ok) {
    await logSecurityEvent(
      "rate_limit_blocked",
      "main",
      key,
      {
        path: pathname.slice(0, 120),
        method: request.method,
        ua: (request.headers.get("user-agent") ?? "").slice(0, 200),
      },
      PROXY.windowMs
    );
    return rateLimitedResponse(result.retryAfterMs ?? PROXY.windowMs);
  }

  return NextResponse.next();
}

export const config = {
  matcher: ["/api/:path*"],
};