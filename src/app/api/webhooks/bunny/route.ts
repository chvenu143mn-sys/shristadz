import { createHmac, timingSafeEqual } from "node:crypto";
import { NextResponse } from "next/server";
import { createAdminClient } from "@/lib/supabase/admin";
import { isValidGuid } from "@/lib/validate";

const ENCODE_DONE = new Set([3, 4]);
const ENCODE_FAILED = new Set([5]);

const SIGNATURE_VERSION = "v1";
const SIGNATURE_ALGORITHM = "hmac-sha256";

function safeEqualHex(a: string, b: string): boolean {
  if (a.length !== b.length) return false;
  const ab = Buffer.from(a, "hex");
  const bb = Buffer.from(b, "hex");
  return ab.length === bb.length && timingSafeEqual(ab, bb);
}

export async function POST(request: Request) {
  const secret = process.env.BUNNY_STREAM_READ_ONLY_API_KEY;
  if (!secret) {
    return NextResponse.json(
      { error: { code: "NOT_CONFIGURED", message: "Webhooks are not configured" } },
      { status: 503 }
    );
  }

  const version = request.headers.get("x-bunnystream-signature-version");
  const algorithm = request.headers.get("x-bunnystream-signature-algorithm");
  if (version !== SIGNATURE_VERSION || algorithm !== SIGNATURE_ALGORITHM) {
    return NextResponse.json(
      { error: { code: "UNAUTHORIZED", message: "Invalid signature metadata" } },
      { status: 401 }
    );
  }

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

  try {
    const supabase = createAdminClient();
    const row = {
      source: "bunny",
      payload: payload as object,
      error_message: ENCODE_FAILED.has(status) ? `Bunny encode failed with status ${status}` : null,
      resolved: ENCODE_DONE.has(status) ? true : false,
    };
    if (ENCODE_DONE.has(status) || ENCODE_FAILED.has(status)) {
      const { error } = await supabase.from("webhook_events").insert(row);
      if (error) throw error;
    }
    return NextResponse.json({ ok: true });
  } catch (err) {
    console.error("[webhooks/bunny] log failed", err);
    return NextResponse.json({ error: { code: "INTERNAL", message: "Failed to record event" } }, { status: 500 });
  }
}
