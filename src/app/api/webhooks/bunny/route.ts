import { createHmac, timingSafeEqual } from "node:crypto";
import { NextResponse } from "next/server";
import { createAdminClient } from "@/lib/supabase/admin";
import { getStreamVideo } from "@/lib/bunny";
import { isValidGuid } from "@/lib/validate";
import { ipKey, rateLimit, rateLimitedResponse } from "@/lib/rate-limit";

const ENCODE_DONE = new Set([3, 4]);
const ENCODE_FAILED = new Set([5]);

/** M6: ceiling on a single video's duration (10 minutes). */
const MAX_DURATION_SECONDS = 600;

const SIGNATURE_VERSION = "v1";
const SIGNATURE_ALGORITHM = "hmac-sha256";

function safeEqualHex(a: string, b: string): boolean {
  if (a.length !== b.length) return false;
  const ab = Buffer.from(a, "hex");
  const bb = Buffer.from(b, "hex");
  return ab.length === bb.length && timingSafeEqual(ab, bb);
}

function clientIp(request: Request): string | null {
  const xff = request.headers.get("x-forwarded-for");
  if (xff) {
    const parts = xff.split(",").map((p) => p.trim()).filter(Boolean);
    const last = parts[parts.length - 1];
    if (last) return last;
  }
  const real = request.headers.get("x-real-ip");
  if (real) return real;
  const addr = request.headers.get("x-vercel-forwarded-for");
  if (!addr) return null;
  const vparts = addr.split(",").map((p) => p.trim()).filter(Boolean);
  return vparts[vparts.length - 1] ?? null;
}

export async function POST(request: Request) {
  const secret = process.env.BUNNY_STREAM_READ_ONLY_API_KEY;
  if (!secret) {
    return NextResponse.json(
      { error: { code: "NOT_CONFIGURED", message: "Webhooks are not configured" } },
      { status: 503 }
    );
  }

  // IP allowlist: if BUNNY_WEBHOOK_ALLOWED_IPS is set, reject every caller
  // whose address is not on it. Bunny Stream signs webhooks from its own
  // hosts, so the allowlist is a cheap second factor against leaked secrets.
  const allowlist = process.env.BUNNY_WEBHOOK_ALLOWED_IPS;
  if (allowlist) {
    const allowed = new Set(
      allowlist.split(",").map((s) => s.trim()).filter(Boolean)
    );
    const ip = clientIp(request);
    if (!ip || !allowed.has(ip)) {
      return NextResponse.json(
        { error: { code: "UNAUTHORIZED", message: "Forbidden caller" } },
        { status: 401 }
      );
    }
  }

  const version = request.headers.get("x-bunnystream-signature-version");
  const algorithm = request.headers.get("x-bunnystream-signature-algorithm");
  if (version !== SIGNATURE_VERSION || algorithm !== SIGNATURE_ALGORITHM) {
    return NextResponse.json(
      { error: { code: "UNAUTHORIZED", message: "Invalid signature metadata" } },
      { status: 401 }
    );
  }

  // M7: throttle before the HMAC check. A flood of well-formed requests with
  // bad signatures otherwise burns CPU on every delivery; the allowlist above
  // is the cheap filter, this bounds the work that follows it.
  const rl = await rateLimit({ key: `bunny-webhook:${ipKey(request)}`, limit: 120, windowMs: 60_000 });
  if (!rl.ok) return rateLimitedResponse(rl.retryAfterMs ?? 60_000);

  const raw = await request.text();
  const signature = request.headers.get("x-bunnystream-signature");
  if (!signature) {
    return NextResponse.json({ error: { code: "UNAUTHORIZED", message: "Missing signature" } }, { status: 401 });
  }
  const expected = createHmac("sha256", secret).update(raw, "utf8").digest("hex");
  if (!safeEqualHex(signature, expected)) {
    return NextResponse.json({ error: { code: "UNAUTHORIZED", message: "Invalid signature" } }, { status: 401 });
  }

  let payload: Record<string, unknown>;
  try {
    payload = JSON.parse(raw) as Record<string, unknown>;
  } catch {
    return NextResponse.json({ error: { code: "BAD_PAYLOAD", message: "Invalid JSON" } }, { status: 400 });
  }

  const guid = String(payload.VideoGuid ?? payload.VideoId ?? "");
  const status = Number(payload.Status);
  if (!isValidGuid(guid)) {
    return NextResponse.json({ error: { code: "BAD_PAYLOAD", message: "Invalid video guid" } }, { status: 400 });
  }

  const handled = ENCODE_DONE.has(status) || ENCODE_FAILED.has(status);
  if (!handled) {
    return NextResponse.json({ ok: true });
  }

  try {
    const supabase = createAdminClient();

    // Replay guard: Bunny may redeliver an event for the same video+status.
    // The fingerprint unique index makes redeliveries a no-op.
    const fingerprint = createHmac("sha256", secret)
      .update(`bunny:${guid}:${status}`, "utf8")
      .digest("hex");

    let error_message: string | null =
      ENCODE_FAILED.has(status) ? `Bunny encode failed with status ${status}` : null;
    let resolved = ENCODE_DONE.has(status);

    // 4.2: verify the transcoded asset is actually playable before declaring
    // success — a webhook with status 3/4 but a missing/locked asset means
    // the video would be dead on arrival.
    if (ENCODE_DONE.has(status)) {
      try {
        const info = await getStreamVideo(guid);
        const duration = Number(info?.length ?? 0);
        if (!(duration > 0)) {
          error_message = "Encoding finished but stream has no playable duration";
          resolved = false;
        } else if (duration > MAX_DURATION_SECONDS) {
          // M6: no upper bound existed, so an oversized upload consumed
          // transcoding and delivery budget with no ceiling. Flag it for
          // review instead of silently accepting it.
          error_message = `Duration ${Math.round(duration)}s exceeds the ${MAX_DURATION_SECONDS}s limit`;
          resolved = false;
        }
      } catch (err) {
        console.error("[webhooks/bunny] duration check failed", err);
        error_message = "Encoding finished but stream lookup failed";
        resolved = false;
      }
    }

    const { error } = await supabase
      .from("webhook_events")
      .upsert(
        {
          source: "bunny",
          payload: payload as object,
          fingerprint,
          error_message,
          resolved,
        },
        { onConflict: "fingerprint", ignoreDuplicates: true }
      );
    if (error) throw error;

    return NextResponse.json({ ok: true });
  } catch (err) {
    console.error("[webhooks/bunny] log failed", err);
    return NextResponse.json({ error: { code: "INTERNAL", message: "Failed to record event" } }, { status: 500 });
  }
}
