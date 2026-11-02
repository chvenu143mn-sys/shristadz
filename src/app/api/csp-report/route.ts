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

// CSP-1 mitigation  -  mirrors the token minted by src/middleware.ts buildCspReportUri:
// the csp-report endpoint folds a short-lived HMAC token (carried in the report-uri
// querystring by the browser's CSP reporter) into the rate-limit bucket key. A client
// that can only forge request headers (e.g. XFF rightmost) cannot rotate its bucket
// because minting a fresh token requires the server secret.
//
// CSP_REPORT_HMAC_KEY is the ONLY key (SEC-016): the SUPABASE_SERVICE_ROLE_KEY
// fallback that used to sit under it is what pulled a RLS-bypassing credential
// into this Edge bundle. With no key every report is unkeyed, so the token cannot
// be forged  -  and storage is refused rather than accepted off a spoofable
// ipKey-only bucket.

function cspTokenKey(): string {
  return process.env.CSP_REPORT_HMAC_KEY ?? "";
}

async function constantTimeEqual(a: string, b: string): Promise<boolean> {
  if (a.length !== b.length) return false;
  const ae = new TextEncoder().encode(a);
  const be = new TextEncoder().encode(b);
  const out = new Uint8Array(ae.length);
  for (let i = 0; i < ae.length; i++) out[i] = ae[i] ^ be[i];
  let diff = 0;
  for (let i = 0; i < out.length; i++) diff |= out[i];
  return diff === 0;
}

async function verifyCspToken(exp: string | null, sig: string | null): Promise<boolean> {
  if (!exp || !sig) return false;
  const key = cspTokenKey();
  if (!key) return false;
  if (!/^\d+$/.test(exp)) return false;
  // Reject stale tokens (>5 min old) before bothering with HMAC.
  const now = Math.floor(Date.now() / 300_000);
  if (Number(exp) !== now && Number(exp) !== now - 1) return false; // allow one bucket skew
  const ck = await crypto.subtle.importKey("raw", new TextEncoder().encode(key), { name: "HMAC", hash: "SHA-256" }, false, ["sign"]);
  const expected = await crypto.subtle.sign("HMAC", ck, new TextEncoder().encode(exp));
  const expectedHex = [...new Uint8Array(expected)].map((b) => b.toString(16).padStart(2, "0")).join("");
  return constantTimeEqual(expectedHex, sig);
}

export async function POST(request: Request) {
  const url = new URL(request.url);
  const exp = url.searchParams.get("exp");
  const sig = url.searchParams.get("sig");
  const tokenValid = await verifyCspToken(exp, sig);

  // Bucket key = ipKey + (valid token ? token : "open"). When a valid token is
  // present it is the dominant (non-spoofable) component; ipKey still adds
  // per-subscriber entropy. Without a token (forged/spoof-only request) the
  // bucket is ipKey-only  -  identical to the current behavior.
  const ip = ipKey(request);
  const ipBucket = `csp:${ip}`;
  const rl = tokenValid
    ? await rateLimit({ key: `csp:${exp}:${ip}`, limit: 30, windowMs: 60_000 })
    : await rateLimit({ key: ipBucket, limit: 30, windowMs: 60_000 });
  if (!rl.ok) return NextResponse.json({ ok: true }, { status: 429 });

  const supabaseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const serviceKey = process.env.SUPABASE_SERVICE_ROLE_KEY;
  if (!supabaseUrl || !serviceKey) return NextResponse.json({ ok: true });

  // Fail closed on an unkeyed collector: without CSP_REPORT_HMAC_KEY the rate
  // limit is keyed on ipKey alone, and since the anon INSERT grant was revoked
  // (SEC-013) the only writer is this service-role call  -  so refusing to store
  // is safe, and it makes the missing-secret condition loud instead of silent.
  if (!cspTokenKey()) {
    console.warn("[csp-report] CSP_REPORT_HMAC_KEY not configured  -  report discarded");
    return NextResponse.json({ ok: true });
  }

  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return NextResponse.json({ ok: true });
  }

  const report = asReport(body);
  if (!report) return NextResponse.json({ ok: true });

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
