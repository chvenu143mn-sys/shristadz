import { NextResponse, type NextRequest } from "next/server";
import { createAdminClient } from "@/lib/supabase/admin";

const GATE_COOKIE = "gn_admin_gate";
const TICKET_TTL_SECONDS = 24 * 60 * 60; // 24h - the ticket is short-lived by design

// Tiny in-memory per-IP rate limiter (5 attempts per 10 min). Module state is
// per-instance on serverless - good enough to slow brute force of the key.
const RATE_WINDOW_MS = 10 * 60 * 1000;
const RATE_MAX_ATTEMPTS = 5;
const attemptsByIp = new Map<string, { count: number; resetAt: number }>();

// One-time tokens stored temporarily (in-memory for serverless, could be Redis for multi-instance)
const pendingTokens = new Map<string, { expiresAt: number; ticketPath: string }>();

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

// Generate a secure one-time token ID
async function generateTokenId(): Promise<string> {
  const arr = new Uint8Array(32);
  crypto.getRandomValues(arr);
  return [...arr].map((b) => b.toString(16).padStart(2, "0")).join("");
}

// Secret unlock endpoint: POST /gate with Authorization: Bearer <ADMIN_ACCESS_KEY>
// This avoids putting the secret in URL query parameters which can be logged.
// Returns a one-time token that must be exchanged for a gate cookie at /gate/claim?token=<token>
export async function POST(request: NextRequest) {
  const ip = getClientIp(request);
  if (isRateLimited(ip)) {
    return new NextResponse("Too many attempts", { status: 429 });
  }

  const authHeader = request.headers.get("authorization") ?? "";
  const bearerMatch = authHeader.match(/^Bearer\s+(.+)$/i);
  const providedKey = bearerMatch ? bearerMatch[1] : "";
  const gateKey = process.env.ADMIN_ACCESS_KEY ?? "";

  if (!gateKey || !providedKey || !constantTimeEqual(providedKey, gateKey)) {
    return new NextResponse("Unauthorized", { status: 401 });
  }

  const tokenId = await generateTokenId();
  const now = Date.now() / 1000;
  
  // Store token for 5 minutes, will be exchanged for a cookie
  pendingTokens.set(tokenId, {
    expiresAt: now + 300, // 5 minutes
    ticketPath: `/gate/claim?token=${tokenId}`
  });

  // Audit log
  try {
    const adminClient = createAdminClient();
    await adminClient.from("admin_audit_log").insert({
      admin_id: null,
      action: "gate_token_generated",
      ip,
      resource_type: "gate",
    });
  } catch (err) {
    console.error("[gate] audit log insert failed", err);
  }

  // Return the token path - this can be followed via a browser redirect
  // or programmatically via fetch with credentials: 'include'
  const url = new URL("/gate/claim?token=" + tokenId, request.nextUrl.origin);
  return NextResponse.redirect(url, 303);
}

// Claim the gate cookie using a one-time token
export async function GET(request: NextRequest) {
  const ip = getClientIp(request);
  const token = request.nextUrl.searchParams.get("token") ?? "";
  
  if (!token) {
    return new NextResponse("Missing token", { status: 400 });
  }

  const pending = pendingTokens.get(token);
  if (!pending) {
    return new NextResponse("Invalid or expired token", { status: 404 });
  }

  const now = Date.now() / 1000;
  if (now > pending.expiresAt) {
    pendingTokens.delete(token);
    return new NextResponse("Token expired", { status: 410 });
  }

  // Consume the one-time token
  pendingTokens.delete(token);

  // Generate the gate ticket
  const gateKey = process.env.ADMIN_ACCESS_KEY ?? "";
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
    console.error("[gate] audit log insert failed", err);
  }

  return res;
}
