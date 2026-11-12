import { NextRequest, NextResponse } from "next/server";
import { createClient } from "@/lib/supabase/server";

const SOURCES = ["github", "uptimerobot", "manual", "vercel"] as const;
type WarmSource = (typeof SOURCES)[number];

function isWarmSource(value: string): value is WarmSource {
  return (SOURCES as readonly string[]).includes(value);
}

function detectSource(request: NextRequest): WarmSource | null {
  const ua = (request.headers.get("user-agent") ?? "").toLowerCase();
  if (ua.includes("uptimerobot")) return "uptimerobot";
  if (ua.includes("github")) return "github";
  return null;
}

/**
 * GET /api/warm-status — last-warmed timestamps for all known warmers.
 * Public read (no personal data).
 */
export async function GET(request: NextRequest) {
  try {
    const supabase = await createClient();
    // Auto-record when a known warmer's user-agent hits this GET directly.
    const detected = detectSource(request);
    if (detected) {
      await (supabase.rpc as any)("record_service_warm", { p_key: detected }).catch(() => null);
    }
    const { data, error } = await (supabase.from("service_warm_status" as any) as any)
      .select("key, last_warmed_at")
      .order("key");
    if (error) throw error;
    return NextResponse.json({ services: data ?? [] });
  } catch {
    return NextResponse.json({ error: "Failed to read warm status" }, { status: 500 });
  }
}

/**
 * POST /api/warm-status — warmer announces itself: `{ source: "github" }`.
 * Public write to a single timestamp row (rate-limited by the proxy bucket).
 */
export async function POST(request: NextRequest) {
  try {
    const body = await request.json().catch(() => null);
    const source = typeof body?.source === "string" ? body.source : null;
    if (!source || !isWarmSource(source)) {
      return NextResponse.json({ error: "Valid source required (github | uptimerobot | manual | vercel)" }, { status: 400 });
    }
    const supabase = await createClient();
    const { error } = await (supabase.rpc as any)("record_service_warm", { p_key: source });
    if (error) throw error;
    return NextResponse.json({ ok: true, source });
  } catch {
    return NextResponse.json({ error: "Failed to record warm ping" }, { status: 500 });
  }
}
