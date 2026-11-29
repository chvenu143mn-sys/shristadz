import { NextRequest, NextResponse } from "next/server";
import { jsonError } from "@/lib/http";
import { requireAuth } from "@/lib/session";
import { ipKey, rateLimit, rateLimitedResponse, FEEDBACK } from "@/lib/rate-limit";
import { sendEmail } from "@/lib/email";
import { verifyTurnstileToken } from "@/lib/turnstile";
import { createAdminClient } from "@/lib/supabase/admin";

function escapeHtml(value: string): string {
  return value.replace(
    /[&<>"']/g,
    (c) =>
      ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c] as string
  );
}

const MESSAGE_MIN = 10;
const MESSAGE_MAX = 1500;

export async function POST(request: NextRequest) {
  const user = await requireAuth().catch(() => null);
  if (!user) return jsonError("Sign in to send feedback.", 401);

  const [perUser, perIp] = await Promise.all([
    rateLimit({ key: `feedback:user:${user.id}`, ...FEEDBACK }),
    rateLimit({ key: `feedback:ip:${ipKey(request)}`, ...FEEDBACK }),
  ]);
  if (!perUser.ok || !perIp.ok) {
    return rateLimitedResponse(
      Math.max(perUser.retryAfterMs ?? 0, perIp.retryAfterMs ?? 0) || FEEDBACK.windowMs
    );
  }

  const body = await request.json().catch(() => ({}));
  const idempotencyKey =
    request.headers.get("idempotency-key") ??
    (typeof body.idempotencyKey === "string" ? body.idempotencyKey : null);
  const turnstileToken =
    request.headers.get("cf-turnstile-response") ??
    (typeof body.turnstileToken === "string" ? body.turnstileToken : null);
  if (!(await verifyTurnstileToken(turnstileToken))) {
    return jsonError("Human check required", 403);
  }
  const message = typeof body.message === "string" ? body.message.trim() : "";
  if (message.length < MESSAGE_MIN) {
    return jsonError(`Tell us a little more  -  at least ${MESSAGE_MIN} characters.`, 400);
  }
  if (message.length > MESSAGE_MAX) {
    return jsonError(`Keep it under ${MESSAGE_MAX} characters.`, 400);
  }

  if (idempotencyKey) {
    if (idempotencyKey.length < 16 || idempotencyKey.length > 128) {
      return jsonError("Invalid idempotency key", 400);
    }
    try {
      const { data: first } = await createAdminClient().rpc("claim_feedback_request", {
        p_key: idempotencyKey,
        p_user_id: user.id,
      });
      // A repeated key is a replay: return success without sending again.
      if (first === false) return NextResponse.json({ ok: true, replay: true });
    } catch {
      // Idempotency is best-effort; the email still goes out.
    }
  }

  const who = user.username || user.email || user.id;
  const result = await sendEmail({
    to: process.env.FEEDBACK_EMAIL?.trim() || "support@getnayi.com",
    subject: `Getnayi feedback  -  ${who}`.slice(0, 200),
    html: `<!doctype html><html><body style="margin:0;padding:16px;background:#000000;font-family:ui-sans-serif,system-ui,-apple-system,Segoe UI,Roboto,sans-serif;">
<p style="color:rgba(255,255,255,.55);font-size:13px;margin:0 0 12px;">Feedback from ${escapeHtml(String(who))} (${escapeHtml(user.id)})</p>
<div style="background:#111318;border:1px solid rgba(255,255,255,.08);border-radius:12px;padding:16px;color:#FFFFFF;font-size:15px;line-height:1.55;white-space:pre-wrap;">${escapeHtml(message)}</div>
</body></html>`,
  });

  if (!result.ok) {
    return jsonError(result.skipped ? "Feedback sending isn't configured yet." : "Couldn't send your feedback. Try again in a few minutes.", 502);
  }
  return NextResponse.json({ ok: true });
}
