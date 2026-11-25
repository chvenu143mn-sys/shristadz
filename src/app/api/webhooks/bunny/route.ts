import { createHmac, timingSafeEqual } from "node:crypto";
import { NextResponse } from "next/server";
import { createAdminClient } from "@/lib/supabase/admin";
import { getStreamVideo } from "@/lib/bunny";
import { isValidGuid } from "@/lib/validate";
import { ipKey, rateLimit, rateLimitedResponse } from "@/lib/rate-limit";
import type { Json } from "@/types/database.types";

const ENCODE_DONE = new Set([3, 4]);
const ENCODE_FAILED = new Set([5]);

/** M6: ceiling on a single video's duration (10 minutes). */
const MAX_DURATION_SECONDS = 600;

const SIGNATURE_VERSION = "v1";
const SIGNATURE_ALGORITHM = "hmac-sha256";

let allowlistWarned = false;

function safeEqualHex(a: string, b: string): boolean {
  if (a.length !== b.length) return false;
  const ab = Buffer.from(a, "hex");
  const bb = Buffer.from(b, "hex");
  return ab.length === bb.length && timingSafeEqual(ab, bb);
}

function ipv4ToInt(ip: string): number | null {
  const parts = ip.split(".");
  if (parts.length !== 4) return null;
  let out = 0;
  for (const p of parts) {
    if (!/^\d+$/.test(p)) return null;
    const n = Number(p);
    if (n < 0 || n > 255) return null;
    out = out * 256 + n;
  }
  return out >>> 0;
}

function matchesCidr(ip: string, entry: string): boolean {
  if (!entry.includes("/")) return ip === entry;
  const slash = entry.lastIndexOf("/");
  const base = entry.slice(0, slash).trim();
  const bits = Number(entry.slice(slash + 1).trim());
  if (!Number.isInteger(bits)) return false;
  if (base.includes(".") && ip.includes(".") && !ip.includes(":")) {
    if (bits < 0 || bits > 32) return false;
    const ipInt = ipv4ToInt(ip);
    const baseInt = ipv4ToInt(base);
    if (ipInt === null || baseInt === null) return false;
    if (bits === 0) return true;
    const mask = bits === 32 ? 0xffffffff : (0xffffffff << (32 - bits)) >>> 0;
    return (ipInt & mask) === (baseInt & mask);
  }
  if (base.includes(":") && ip.includes(":")) {
    if (bits < 0 || bits > 128) return false;
    const expand = (v: string): number[] | null => {
      const halves = v.split("::");
      if (halves.length > 2) return null;
      const head = halves[0] ? halves[0].split(":") : [];
      const tail = halves.length === 2 && halves[1] ? halves[1].split(":") : [];
      for (const g of [...head, ...tail]) if (!/^[0-9a-fA-F]{1,4}$/.test(g)) return null;
      const missing = 8 - (head.length + tail.length);
      if (halves.length === 1 && missing !== 0) return null;
      if (halves.length === 2 && missing < 0) return null;
      const groups = [...head, ...Array(Math.max(0, missing)).fill("0"), ...tail];
      if (groups.length !== 8) return null;
      return groups.map((g) => parseInt(g, 16));
    };
    const ipG = expand(ip.split("%")[0]);
    const baseG = expand(base.split("%")[0]);
    if (!ipG || !baseG) return ip === entry;
    let remaining = bits;
    for (let i = 0; i < 8; i++) {
      if (remaining <= 0) return true;
      const take = Math.min(16, remaining);
      const mask = take === 16 ? 0xffff : (0xffff << (16 - take)) & 0xffff;
      if ((ipG[i] & mask) !== (baseG[i] & mask)) return false;
      remaining -= take;
    }
    return true;
  }
  return false;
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
  // The address uses the same derivation as rate limiting (ipKey) so both
  // checks agree on who the caller is.
  const allowlist = process.env.BUNNY_WEBHOOK_ALLOWED_IPS;
  const derivedIp = ipKey(request);
  const ip = derivedIp === "unknown" ? null : derivedIp;
  if (allowlist) {
    const entries = allowlist.split(",").map((s) => s.trim()).filter(Boolean);
    const ok = ip ? entries.some((e) => matchesCidr(ip, e)) : false;
    if (!ok) {
      return NextResponse.json(
        { error: { code: "UNAUTHORIZED", message: "Forbidden caller" } },
        { status: 401 }
      );
    }
  } else if (process.env.NODE_ENV === "production") {
    // Fail closed: an empty allowlist in production removes a whole
    // defence-in-depth layer. The HMAC is still authoritative, but a leaked
    // read-only signing key must not be sufficient from any host on the net.
    if (!allowlistWarned) {
      allowlistWarned = true;
      console.error(
        "[webhooks/bunny] BUNNY_WEBHOOK_ALLOWED_IPS is empty in production  -  rejecting all webhooks."
      );
    }
    return NextResponse.json(
      { error: { code: "NOT_CONFIGURED", message: "Webhook IP allowlist is not configured" } },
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

    // Replay guard: Bunny may redeliver an event for the same video.
    // The fingerprint is GUID-stable (not status-dependent) so all status
    // transitions for the same video are deduped to one row. This prevents
    // the re-run-of-compensation issue where a redelivered status 3 after
    // a processed status 4 would create a new row and re-run notification/refund logic.
    const fingerprint = createHmac("sha256", secret)
      .update(`bunny:${guid}`, "utf8")
      .digest("hex");

    let error_message: string | null =
      ENCODE_FAILED.has(status) ? `Bunny encode failed with status ${status}` : null;
    let resolved = ENCODE_DONE.has(status);
    // Compensation below runs only for definitively-broken assets. A transient
    // stream-lookup failure must NOT trigger it  -  the asset may be healthy.
    let assetBroken = ENCODE_FAILED.has(status);

    // 4.2: verify the transcoded asset is actually playable before declaring
    // success  -  a webhook with status 3/4 but a missing/locked asset means
    // the video would be dead on arrival.
    if (ENCODE_DONE.has(status)) {
      try {
        const info = await getStreamVideo(guid);
        const duration = Number(info?.length ?? 0);
        if (!(duration > 0)) {
          error_message = "Encoding finished but stream has no playable duration";
          resolved = false;
          assetBroken = true;
        } else if (duration > MAX_DURATION_SECONDS) {
          // M6: no upper bound existed, so an oversized upload consumed
          // transcoding and delivery budget with no ceiling. Flag it for
          // review instead of silently accepting it.
          error_message = `Duration ${Math.round(duration)}s exceeds the ${MAX_DURATION_SECONDS}s limit`;
          resolved = false;
          assetBroken = true;
        }
      } catch (err) {
        console.error("[webhooks/bunny] duration check failed", err);
        error_message = "Encoding finished but stream lookup failed";
        resolved = false;
      }
    }

    // Journal insert, not an upsert: the unique index on fingerprint is PARTIAL
    // (`WHERE fingerprint IS NOT NULL`), and PostgREST emits a bare
    // `ON CONFLICT (fingerprint) DO NOTHING` for ignoreDuplicates, which cannot
    // infer a partial index  -  every delivery died on 42P10 here and the
    // compensation below never ran. A plain insert lets the index itself
    // report the redelivery.
    const { data, error } = await supabase
      .from("webhook_events")
      .insert({
        source: "bunny",
        payload: payload as unknown as NonNullable<Json>,
        fingerprint,
        error_message,
        resolved,
      })
      .select("id");
    // 23505 = unique_violation -> Bunny redelivered an event this guid already
    // produced. The journal row is the replay guard, so compensation below runs
    // only for the delivery that actually created the row.
    const redelivery =
      error?.code === "23505" || (!error && !(Array.isArray(data) && data.length > 0));
    if (error && !redelivery) throw error;

    // Compensation for definitively-broken assets: the bytes will never play,
    // so (a) hide the PENDING row before moderation can approve a dead player,
    // (b) refund the uploader's monthly slot, (c) tell them to re-upload.
    // Best-effort only  -  the journal row above is the source of truth and
    // this must never turn a recorded webhook into a 500.
    if (assetBroken && !redelivery) {
      try {
        const { data: session } = await supabase
          .from("VideoUpload")
          .select("userId")
          .eq("guid", guid)
          .maybeSingle();
        const ownerId =
          session && typeof (session as { userId?: unknown }).userId === "string"
            ? (session as { userId: string }).userId
            : null;
        await supabase
          .from("Video")
          .update({ status: "REMOVED" })
          .eq("status", "PENDING")
          .like("videoUrl", `%${guid}%`);
        if (ownerId) {
          await supabase.rpc("release_video_upload", { p_user_id: ownerId }).then(
            () => undefined,
            () => undefined
          );
          await supabase
            .from("Notification")
            .insert({
              id: crypto.randomUUID(),
              userId: ownerId,
              type: "MODERATION",
              title: "Video processing failed",
              body: "Your video could not be processed. Your upload slot was refunded  -  please try uploading again.",
            })
            .then(
              () => undefined,
              () => undefined
            );
        }
      } catch (compErr) {
        console.error("[webhooks/bunny] compensation failed", compErr);
      }
    }

    return NextResponse.json({ ok: true });
  } catch (err) {
    console.error("[webhooks/bunny] log failed", err);
    return NextResponse.json({ error: { code: "INTERNAL", message: "Failed to record event" } }, { status: 500 });
  }
}
