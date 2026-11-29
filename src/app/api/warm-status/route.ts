import { timingSafeEqual } from "node:crypto";
import { NextRequest, NextResponse } from "next/server";
import { createAdminClient } from "@/lib/supabase/admin";
import { createClient } from "@/lib/supabase/server";

const SOURCES = ["github", "uptimerobot", "manual", "vercel"] as const;
type WarmSource = (typeof SOURCES)[number];

function isWarmSource(value: string): value is WarmSource {
  return (SOURCES as readonly string[]).includes(value);
}

/** Constant-time bearer compare so the secret cannot be probed byte by byte. */
function safeEqual(a: string, b: string): boolean {
  const ab = Buffer.from(a, "utf8");
  const bb = Buffer.from(b, "utf8");
  if (ab.length !== bb.length) return false;
  return timingSafeEqual(ab, bb);
}

/**
 * The warm marker is a signal other people trust ("the warmer is alive"), so it
 * can only be written by a caller that knows CRON_SECRET - the same rule every
 * cron route follows. A missing secret fails closed: no writes at all.
 * Warmers authenticate with `Authorization: Bearer $CRON_SECRET`.
 */
function isAuthorizedWarmer(request: NextRequest): boolean {
  const secret = process.env.CRON_SECRET;
  if (!secret) return false;
  const header = request.headers.get("authorization") ?? "";
  const prefix = "Bearer ";
  if (!header.startsWith(prefix)) return false;
  return safeEqual(header.slice(prefix.length).trim(), secret);
}

function detectSource(request: NextRequest): WarmSource | null {
  const ua = (request.headers.get("user-agent") ?? "").toLowerCase();
  if (ua.includes("uptimerobot")) return "uptimerobot";
  if (ua.includes("github")) return "github";
  return null;
}

async function recordWarm(source: WarmSource): Promise<void> {
  await createAdminClient()
    .rpc("record_service_warm", { p_key: source })
    .then(
      () => undefined,
      () => undefined
    );
}

/**
 * GET /api/warm-status - last-warmed timestamps for all known warmers.
 * Public read (no personal data). The write is secret-gated.
 */
export async function GET(request: NextRequest) {
  try {
    // Auto-record when an authenticated warmer's user-agent hits this GET.
    const detected = detectSource(request);
    if (detected && isAuthorizedWarmer(request)) await recordWarm(detected);
    const supabase = await createClient();
    const { data, error } = await supabase
      .from("service_warm_status")
      .select("key, last_warmed_at")
      .order("key");
    if (error) throw error;
    return NextResponse.json({ services: data ?? [] });
  } catch {
    return NextResponse.json({ error: "Failed to read warm status" }, { status: 500 });
  }
}

/**
 * POST /api/warm-status - warmer announces itself: `{ source: "github" }`.
 * Requires `Authorization: Bearer $CRON_SECRET`.
 */
export async function POST(request: NextRequest) {
  if (!isAuthorizedWarmer(request)) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }
  try {
    const body = await request.json().catch(() => null);
    const source = typeof body?.source === "string" ? body.source : null;
    if (!source || !isWarmSource(source)) {
      return NextResponse.json({ error: "Valid source required (github | uptimerobot | manual | vercel)" }, { status: 400 });
    }
    const admin = createAdminClient();
    const { error } = await admin.rpc("record_service_warm", { p_key: source });
    if (error) throw error;
    return NextResponse.json({ ok: true, source });
  } catch {
    return NextResponse.json({ error: "Failed to record warm ping" }, { status: 500 });
  }
}
