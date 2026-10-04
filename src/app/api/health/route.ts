import { isStorageConfigured, isStreamConfigured } from "@/lib/bunny";
import { redis } from "@/lib/redis";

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

export async function GET(): Promise<Response> {
  const [supabase] = await Promise.all([checkSupabase()]);
  const checks = {
    supabase,
    redis: redis.isEnabled() ? ("ok" as const) : ("unconfigured" as const),
    bunnyStream: isStreamConfigured() ? ("ok" as const) : ("unconfigured" as const),
    bunnyStorage: isStorageConfigured() ? ("ok" as const) : ("unconfigured" as const),
  };
  const ok = checks.supabase !== "fail";
  return Response.json(
    { ok, service: "getnayi", time: new Date().toISOString(), checks },
    { status: ok ? 200 : 503, headers: { "Cache-Control": "no-store" } }
  );
}
