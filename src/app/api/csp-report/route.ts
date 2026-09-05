import { createClient } from "@supabase/supabase-js";
import { NextResponse } from "next/server";
import { ipKey, rateLimit } from "@/lib/rate-limit";

export const runtime = "edge";

function clamp(value: unknown, max: number): string | null {
  if (typeof value !== "string") return null;
  const clean = value.replace(/[\u0000-\u001f\u007f]/g, "").trim();
  return clean ? clean.slice(0, max) : null;
}

function clampInt(value: unknown): number | null {
  return typeof value === "number" && Number.isFinite(value) ? Math.trunc(value) : null;
}

type RawReport = Record<string, unknown>;

function asReport(body: unknown): RawReport | null {
  if (!body || typeof body !== "object") return null;
  if ("csp-report" in (body as RawReport)) {
    const inner = (body as RawReport)["csp-report"];
    return inner && typeof inner === "object" ? (inner as RawReport) : null;
  }
  // report-to / reports+json shape: an array of { type, body }
  if (Array.isArray(body)) {
    const first = body.find((r) => r && typeof r === "object" && "body" in r);
    if (first && typeof first === "object") {
      const b = (first as RawReport).body;
      return b && typeof b === "object" ? (b as RawReport) : null;
    }
  }
  return null;
}

export async function POST(request: Request) {
  const rl = await rateLimit({ key: `csp:${ipKey(request)}`, limit: 30, windowMs: 60_000 });
  if (!rl.ok) return NextResponse.json({ ok: true }, { status: 429 });

  const supabaseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const serviceKey = process.env.SUPABASE_SERVICE_ROLE_KEY;
  if (!supabaseUrl || !serviceKey) return NextResponse.json({ ok: true });

  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return NextResponse.json({ ok: true });
  }

  const report = asReport(body);
  if (!report) return NextResponse.json({ ok: true });

  const ip = ipKey(request);

  const admin = createClient(supabaseUrl, serviceKey, { auth: { persistSession: false } });

  const rawJson = JSON.stringify(report);
  const raw = rawJson.length > 4096 ? { truncated: rawJson.slice(0, 4096) } : report;

  await admin.from("csp_reports").insert({
    document_uri: clamp(report["document-uri"], 2000),
    violated_directive: clamp(report["violated-directive"], 200),
    effective_directive: clamp(report["effective-directive"], 200),
    blocked_uri: clamp(report["blocked-uri"], 2000),
    source_file: clamp(report["source-file"], 2000),
    line_number: clampInt(report["line-number"]),
    column_number: clampInt(report["column-number"]),
    script_sample: clamp(report["script-sample"], 1000),
    disposition: clamp(report["disposition"], 50),
    user_agent: clamp(request.headers.get("user-agent"), 500),
    ip,
    raw,
  });

  return NextResponse.json({ ok: true });
}
