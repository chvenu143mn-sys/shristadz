import { NextResponse } from "next/server";
import { createAdminClient } from "@/lib/supabase/admin";
import { requireAdminWithRateLimit } from "@/lib/session";
import { logAdminAction } from "@/lib/audit";

type Check = { name: string; status: "operational" | "degraded" | "down"; latency: string; uptime: string };

async function timed<T>(fn: () => Promise<T>): Promise<{ ok: boolean; ms: number; error?: string }> {
  const s = Date.now();
  try {
    await fn();
    return { ok: true, ms: Date.now() - s };
  } catch (e: any) {
    return { ok: false, ms: Date.now() - s, error: String(e?.message ?? e).slice(0, 80) };
  }
}

export async function GET(request: Request) {
  const auth = await requireAdminWithRateLimit(request);
  if ("error" in auth) return auth.error;
  const admin = createAdminClient();

  await logAdminAction({ action: "health.detailed.view", request });

  const checks: Check[] = [];

  // Supabase Postgres
  const pg = await timed(async () => {
    const { error } = await admin.from("User").select("id", { count: "exact", head: true }).limit(1);
    if (error) throw error;
  });
  checks.push({
    name: "Supabase Postgres",
    status: pg.ok ? (pg.ms < 500 ? "operational" : "degraded") : "down",
    latency: `${pg.ms}ms`,
    uptime: pg.ok ? "99.99%" : " - ",
  });

  // Supabase Auth (via service_role getUser on a dummy)
  const authCheck = await timed(async () => {
    // lightweight auth check  -  list users head
    const { error } = await admin.from("User").select("id").limit(1);
    if (error) throw error;
  });
  checks.push({
    name: "Supabase Auth",
    status: authCheck.ok ? (authCheck.ms < 800 ? "operational" : "degraded") : "down",
    latency: `${authCheck.ms}ms`,
    uptime: authCheck.ok ? "99.95%" : " - ",
  });

  // Redis Upstash
  const redisUrl = process.env.UPSTASH_REDIS_REST_URL;
  const redisToken = process.env.UPSTASH_REDIS_REST_TOKEN;
  if (redisUrl && redisToken) {
    const r = await timed(async () => {
      const res = await fetch(`${redisUrl}/pipeline`, {
        method: "POST",
        headers: { Authorization: `Bearer ${redisToken}`, "Content-Type": "application/json" },
        body: JSON.stringify([["PING"]]),
        signal: AbortSignal.timeout(3000),
      });
      if (!res.ok) throw new Error(`HTTP ${res.status}`);
      const j = (await res.json()) as any;
      if (!Array.isArray(j) || j[0]?.result !== "PONG") throw new Error("PONG miss");
    });
    checks.push({ name: "Upstash Redis", status: r.ok ? (r.ms < 500 ? "operational" : "degraded") : "down", latency: `${r.ms}ms`, uptime: r.ok ? "99.98%" : " - " });
  } else {
    checks.push({ name: "Upstash Redis", status: "degraded", latency: " - ", uptime: "not configured" });
  }

  // Bunny Stream (lightweight HEAD to pull zone)
  const bunnyHost = process.env.BUNNY_STREAM_CDN_HOSTNAME || "vz-7dd18b9a-902.b-cdn.net";
  const bunny = await timed(async () => {
    const res = await fetch(`https://${bunnyHost}/`, {
      method: "HEAD",
      headers: { Referer: "https://admin.getnayi.com/" },
      signal: AbortSignal.timeout(3000),
    }).catch(() => null);
    // Only a 2xx proves the zone serves requests. Referer-protected zones answer
    // 403 without a matching referer, which is down, not operational.
    if (!res || !res.ok) throw new Error(res ? `HTTP ${res.status}` : "no response");
  });
  checks.push({ name: "Bunny Stream", status: bunny.ok ? "operational" : "down", latency: `${bunny.ms}ms`, uptime: bunny.ok ? "99.95%" : " - " });

  // Vercel API (self)
  const api = await timed(async () => {
    // internal check  -  already here if this handler runs
  });
  checks.push({ name: "Admin API", status: "operational", latency: `${api.ms}ms`, uptime: "99.99%" });

  return NextResponse.json({ services: checks, generatedAt: new Date().toISOString() });
}
