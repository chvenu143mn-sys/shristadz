import { NextResponse, type NextRequest } from "next/server";
import { createAdminClient } from "@/lib/supabase/admin";

const GATE_COOKIE = "gn_admin_gate";
const TICKET_TTL_SECONDS = 24 * 60 * 60; // 24h - the ticket is short-lived by design

// Tiny in-memory per-IP rate limiter (5 attempts per 10 min). Module state is
// per-instance on serverless - good enough to slow brute force of the key.
const RATE_WINDOW_MS = 10 * 60 * 1000;
const RATE_MAX_ATTEMPTS = 5;
const attemptsByIp = new Map<string, { count: number; resetAt: number }>();

async function sha256Hex(input: string): Promise<string> {
  const digest = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(input));
  return [...new Uint8Array(digest)].map((b) => b.toString(16).padStart(2, "0")).join("");
}

async function hmacHex(key: string, message: string): Promise<string> {
  const cryptoKey = await crypto.subtle.importKey(
    "raw",
    new TextEncoder().encode(key),
    { name: "HMAC", hash: "SHA-256" },
    false,
    ["sign"]
  );
  const sig = await crypto.subtle.sign("HMAC", cryptoKey, new TextEncoder().encode(message));
  return [...new Uint8Array(sig)].map((b) => b.toString(16).padStart(2, "0")).join("");
}

function constantTimeEqual(a: string, b: string): boolean {
  if (a.length !== b.length) return false;
  let diff = 0;
  for (let i = 0; i < a.length; i++) diff |= a.charCodeAt(i) ^ b.charCodeAt(i);
  return diff === 0;
}

function getClientIp(request: NextRequest): string {
  const forwarded = request.headers.get("x-forwarded-for");
  if (forwarded) return forwarded.split(",")[0].trim() || "unknown";
  return "unknown";
}

function isRateLimited(ip: string): boolean {
  const now = Date.now();
  if (attemptsByIp.size > 1000) {
    for (const [key, rec] of attemptsByIp) {
      if (now > rec.resetAt) attemptsByIp.delete(key);
    }
  }
  const rec = attemptsByIp.get(ip);
  if (!rec || now > rec.resetAt) {
    attemptsByIp.set(ip, { count: 1, resetAt: now + RATE_WINDOW_MS });
    return false;
  }
  rec.count += 1;
  return rec.count > RATE_MAX_ATTEMPTS;
}

// Secret unlock link: /gate?key=<ADMIN_ACCESS_KEY>
// On success the visitor receives a device-bound, 24h ticket cookie. The raw
// key is never stored in the browser - only `exp.<uaHash>.<sig>`.
export async function GET(request: NextRequest) {
  const ip = getClientIp(request);
  if (isRateLimited(ip)) {
    return new NextResponse("Not found", { status: 404 });
  }

  const key = request.nextUrl.searchParams.get("key") ?? "";
  const gateKey = process.env.ADMIN_ACCESS_KEY ?? "";

  if (!gateKey || !key || !constantTimeEqual(key, gateKey)) {
    return new NextResponse("Not found", { status: 404 });
  }

  const ua = request.headers.get("user-agent") ?? "";
  const exp = Math.floor(Date.now() / 1000) + TICKET_TTL_SECONDS;
  const uaHash = await sha256Hex(ua);
  const sig = await hmacHex(gateKey, `${exp}.${uaHash}`);
  const ticket = `${exp}.${uaHash}.${sig}`;

  const res = NextResponse.redirect(new URL("/dashboard", request.nextUrl.origin));
  res.cookies.set(GATE_COOKIE, ticket, {
    httpOnly: true,
    sameSite: "lax",
    secure: process.env.NODE_ENV === "production",
    path: "/",
    maxAge: TICKET_TTL_SECONDS,
  });

  try {
    const adminClient = createAdminClient();
    await adminClient.from("admin_audit_log").insert({
      admin_id: null,
      action: "gate_unlock",
      ip,
      resource_type: "gate",
    });
  } catch (err) {
    // Logging must never block the gate - the ticket is already issued.
    console.error("[gate] audit log insert failed", err);
  }

  return res;
}
