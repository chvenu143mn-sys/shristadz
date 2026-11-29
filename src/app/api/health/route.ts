import { timingSafeEqual } from "node:crypto";
import { isStorageConfigured, isStreamConfigured } from "@/lib/bunny";
import { redis } from "@/lib/redis";
import { getCircuitBreakerMetrics, getAllCircuitBreakers } from "@/lib/circuit-breaker";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

async function checkSupabase(): Promise<"ok" | "fail" | "unconfigured"> {
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const key = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;
  if (!url || !key) return "unconfigured";
  try {
    const res = await fetch(`${url}/rest/v1/AppSetting?select=value&limit=1`, {
      headers: { apikey: key, Authorization: `Bearer ${key}` },
      signal: AbortSignal.timeout(3000),
    });
    return res.ok ? "ok" : "fail";
  } catch {
    return "fail";
  }
}

/** Constant-time bearer compare so the secret cannot be probed byte by byte. */
function safeEqual(a: string, b: string): boolean {
  const ab = Buffer.from(a, "utf8");
  const bb = Buffer.from(b, "utf8");
  if (ab.length !== bb.length) return false;
  return timingSafeEqual(ab, bb);
}

/**
 * Public liveness: a single boolean (SEC-015).
 *
 * The per-integration `{supabase, redis, bunnyStream, bunnyStorage}` breakdown
 * told an unauthenticated caller exactly which mitigations were live  -  e.g.
 * "redis: unconfigured" means every rate limit in the app is per-instance
 * memory rather than a shared store. The detail is still available to the
 * operator behind CRON_SECRET. Public uptime monitors should use
 * /api/health/live and /api/health/ready instead of this legacy route.
 */
export async function GET(request: Request): Promise<Response> {
  const secret = process.env.CRON_SECRET;
  const auth = request.headers.get("authorization") ?? "";
  const privileged = Boolean(secret) && safeEqual(auth, `Bearer ${secret}`);

  const [supabase] = await Promise.all([checkSupabase()]);
  const ok = supabase !== "fail";
  const noStore = { "Cache-Control": "no-store" };

  if (!privileged) {
    return Response.json({ ok }, { status: ok ? 200 : 503, headers: noStore });
  }

  return Response.json(
    {
      ok,
      service: "getnayi",
      time: new Date().toISOString(),
      checks: {
        supabase,
        redis: redis.isEnabled() ? ("ok" as const) : ("unconfigured" as const),
        bunnyStream: isStreamConfigured() ? ("ok" as const) : ("unconfigured" as const),
        bunnyStorage: isStorageConfigured() ? ("ok" as const) : ("unconfigured" as const),
      },
      circuitBreakers: getCircuitBreakerMetrics(),
      circuitBreakerStates: Object.fromEntries(
        Array.from(getAllCircuitBreakers().entries()).map(([name, cb]) => [
          name,
          cb.metrics.state,
        ])
      ),
    },
    { status: ok ? 200 : 503, headers: noStore }
  );
}