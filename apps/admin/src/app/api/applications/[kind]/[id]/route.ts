import { NextRequest, NextResponse } from "next/server";
import { adminError } from "@/lib/api-error";
import { logAdminAction } from "@/lib/audit";
import { createAdminClient } from "@/lib/supabase/admin";
import { requireAdminWithRateLimit } from "@/lib/session";
import { notifyUser } from "@/lib/notify";
import { sendEmail } from "@/lib/email";

type Ctx = { params: Promise<{ kind: string; id: string }> };

type Kind = "brand" | "creator" | "elite";

const DECISIONS = new Set(["APPROVE", "REJECT"]);

// PostgREST hands back a `returns jsonb` result already parsed, but depending on
// client/version it can arrive as a JSON string (or an array). Normalise once so
// both `status` and `applicantEmail` are read from the same shape  -  reading the
// raw value for one and a guarded value for the other is how an approved
// application ends up with no recipient and a silently skipped email.
function asRecord(raw: unknown): Record<string, unknown> | null {
  let value = raw;
  if (typeof value === "string") {
    try {
      value = JSON.parse(value);
    } catch {
      return null;
    }
  }
  return value && typeof value === "object" && !Array.isArray(value)
    ? (value as Record<string, unknown>)
    : null;
}

function nounFor(kind: Kind): string {
  if (kind === "brand") return "brand application";
  if (kind === "creator") return "creator application";
  return "Elite request";
}

function decisionSubject(kind: Kind, decision: "APPROVE" | "REJECT", feedback: string): string {
  const noun = nounFor(kind);
  if (decision === "APPROVE") return `Your Getnayi ${noun} was approved`;
  if (feedback.trim()) return `Your Getnayi ${noun} needs changes`;
  return `Your Getnayi ${noun} reviewed`;
}

// Elite approvals need more than a boolean: a creator on FREE is activated
// immediately (ACTIVE), while a paying Silver/Gold holder keeps their plan and
// only receives an offer to switch (OFFERED). One generic "you're approved"
// line would tell the paying half of them something untrue.
interface DecisionContext {
  status?: string | null;
  durationDays?: number | null;
  validUntil?: string | null;
}

function decisionBody(
  kind: Kind,
  decision: "APPROVE" | "REJECT",
  feedback: string,
  ctx: DecisionContext = {}
): string {
  if (decision === "APPROVE") {
    if (kind === "elite") {
      const until = ctx.validUntil
        ? new Date(ctx.validUntil).toLocaleDateString("en-IN")
        : null;
      const window =
        ctx.durationDays && until
          ? ` for ${ctx.durationDays} days (until ${until})`
          : until
            ? ` until ${until}`
            : "";
      return ctx.status === "OFFERED"
        ? `Your Elite request was approved${window}. You keep your current plan  -  switch to Elite from Settings → Billing whenever you are ready.`
        : `Your Elite access is active${window}. Switching is done from Settings → Billing.`;
    }
    return kind === "brand"
      ? "Your brand account is ready. Complete your brand profile to start posting deals."
      : "Your creator account is ready. You can now upload videos and post deals.";
  }
  const reason = feedback.trim();
  return reason
    ? `Your application needs changes: ${reason}`
    : "Your application was reviewed. Check your account for next steps.";
}

function escapeHtml(value: string): string {
  return value.replace(/[&<>"']/g, (c) =>
    c === "&" ? "&amp;" : c === "<" ? "&lt;" : c === ">" ? "&gt;" : c === '"' ? "&quot;" : "&#39;"
  );
}

function decisionHtml(subject: string, body: string): string {
  return `<!doctype html><html><body style="margin:0;padding:24px;background:#000000;font-family:ui-sans-serif,system-ui,sans-serif;color:#FFFFFF;"><div style="max-width:520px;margin:0 auto;"><h1 style="font-size:18px;font-weight:600;margin:0 0 12px;">${escapeHtml(subject)}</h1><p style="color:rgba(255,255,255,.72);font-size:15px;line-height:1.5;margin:0;">${escapeHtml(body)}</p></div></body></html>`;
}

export async function POST(request: NextRequest, { params }: Ctx) {
  try {
    const auth = await requireAdminWithRateLimit(request);
    if ("error" in auth) return auth.error;
    const adminUserId = auth.user.id;
    const admin = createAdminClient();
    const { kind, id } = await params;
    if (kind !== "brand" && kind !== "creator" && kind !== "elite") {
      return adminError(request, "Not found", 404);
    }

    const body = await request.json().catch(() => ({}));
    const decision: "APPROVE" | "REJECT" | null =
      typeof body.decision === "string" && DECISIONS.has(body.decision) ? body.decision : null;
    const feedback = typeof body.feedback === "string" ? body.feedback.trim() : "";
    if (!decision) {
      return adminError(request, "Invalid decision", 400);
    }
    if (decision === "REJECT" && !feedback) {
      return adminError(request, "Feedback is required", 400);
    }

    // Elite is granted for a chosen period, so approving one means choosing a
    // duration. Validate here rather than letting the RPC's CHECK raise: this
    // answers 400 with a sentence the console can render. Rejecting takes no
    // duration. Accepts a number or a numeric string because a number input's
    // DOM value is a string.
    let eliteDurationDays: number | null = null;
    if (kind === "elite" && decision === "APPROVE") {
      const raw = body.durationDays;
      const days =
        typeof raw === "number"
          ? Math.trunc(raw)
          : typeof raw === "string" && raw.trim() !== ""
            ? Math.trunc(Number(raw))
            : NaN;
      if (!Number.isFinite(days) || days < 1 || days > 3660) {
        return adminError(request, "Duration must be between 1 and 3660 days", 400);
      }
      eliteDurationDays = days;
    }

    let rpcName:
      | "review_brand_application"
      | "approve_creator_application"
      | "reject_creator_application"
      | "decide_elite_request";
    if (kind === "elite") {
      rpcName = "decide_elite_request";
    } else if (kind === "brand") {
      rpcName = "review_brand_application";
    } else if (decision === "APPROVE") {
      rpcName = "approve_creator_application";
    } else {
      rpcName = "reject_creator_application";
    }

    const { data, error: rpcError } =
      rpcName === "decide_elite_request"
        ? await admin.rpc(rpcName, {
            p_id: id,
            p_decision: decision,
            p_duration_days: eliteDurationDays ?? undefined,
            p_feedback: feedback || undefined,
            p_admin: adminUserId,
          })
        : rpcName === "review_brand_application"
        ? await admin.rpc(rpcName, {
            p_id: id,
            p_decision: decision,
            p_feedback: (feedback || null) as unknown as string,
            p_admin_user_id: adminUserId,
          })
        : rpcName === "approve_creator_application"
          ? await admin.rpc(rpcName, { p_application_id: id, p_admin_user_id: adminUserId })
          : await admin.rpc(rpcName, {
              p_application_id: id,
              p_admin_user_id: adminUserId,
              p_reason: feedback,
            });
    if (rpcError) {
      const message = String(rpcError.message ?? rpcError);
      if (/already|not found|not eligible|no longer eligible/i.test(message)) {
        return adminError(request, message, 409);
      }
      if (/feedback is required|duration must be between/i.test(message)) {
        return adminError(request, message, 400);
      }
      console.error("Admin application review RPC error:", rpcError);
      return adminError(request, "Failed to review application", 500);
    }

    const resultRecord = asRecord(data);
    const status =
      typeof resultRecord?.status === "string" && resultRecord.status
        ? resultRecord.status
        : decision === "APPROVE"
          ? "APPROVED"
          : "REJECTED";

    // `decide_elite_request` reports the real outcome (ACTIVE = already applied
    // on a FREE account, OFFERED = a paying creator must still opt in), and the
    // grant window it set. The email needs both to say something true.
    const ctx: DecisionContext = {
      status,
      durationDays:
        typeof resultRecord?.durationDays === "number"
          ? resultRecord.durationDays
          : eliteDurationDays,
      validUntil: typeof resultRecord?.validUntil === "string" ? resultRecord.validUntil : null,
    };

    await logAdminAction({
      action: `application.${kind}.review`,
      resourceType:
        kind === "brand"
          ? "BrandApplication"
          : kind === "creator"
            ? "CreatorApplication"
            : "EliteGrant",
      resourceId: id,
      after: {
        decision,
        feedback: feedback || null,
        ...(kind === "elite" ? { durationDays: eliteDurationDays, status } : {}),
      },
      request,
    });

    let emailTo: string | null = null;
    if (kind === "brand") {
      const candidate = resultRecord?.applicantEmail;
      emailTo = typeof candidate === "string" && candidate ? candidate : null;
    } else {
      const resultUserId = resultRecord?.userId;
      if (typeof resultUserId === "string" && resultUserId) {
        const { data: applicant } = await admin
          .from("User")
          .select("email")
          .eq("id", resultUserId)
          .maybeSingle();
        emailTo = applicant?.email ?? null;
        const isElite = kind === "elite";
        await notifyUser({
          userId: resultUserId,
          type: "ACCOUNT_UPDATE",
          title: isElite
            ? decision === "APPROVE"
              ? "Elite request approved"
              : "Elite request reviewed"
            : decision === "APPROVE"
              ? "Creator application approved"
              : "Creator application reviewed",
          body: isElite
            ? decision === "APPROVE"
              ? ctx.status === "OFFERED"
                ? "Your Elite request was approved. Switch to Elite from Settings → Billing when ready."
                : "Your Elite access is active."
              : `Your Elite request needs changes: ${feedback}`.slice(0, 500)
            : decision === "APPROVE"
              ? "Your creator application was approved. Your creator account is ready."
              : `Your creator application needs changes: ${feedback}`.slice(0, 500),
          data: {
            kind: isElite ? "elite_grant" : "creator_application",
            applicationId: id,
            decision,
          },
        });
      }
    }

    if (!emailTo) {
      console.error(
        "[applications] no applicant email resolved:",
        kind,
        decision,
        "recipientSource=rpc"
      );
    } else {
      const subject = decisionSubject(kind, decision, feedback);
      const sent = await sendEmail({
        to: emailTo,
        subject,
        html: decisionHtml(subject, decisionBody(kind, decision, feedback, ctx)),
      });
      if (sent.ok) {
        console.log("[applications] decision email dispatched:", kind, decision);
      } else {
        console.error("[applications] decision email NOT sent:", {
          kind,
          decision,
          reason: sent.skipped ? "skipped" : "error",
          detail: sent.error ?? "unknown",
        });
      }
    }

    return NextResponse.json({ ok: true, status, application: data ?? null });
  } catch (error) {
    console.error("Admin application review error:", error);
    return adminError(request, "Failed to review application", 500);
  }
}
