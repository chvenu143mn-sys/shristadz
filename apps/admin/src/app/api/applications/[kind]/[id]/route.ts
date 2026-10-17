import { NextRequest, NextResponse } from "next/server";
import { adminError } from "@/lib/api-error";
import { logAdminAction } from "@/lib/audit";
import { createAdminClient } from "@/lib/supabase/admin";
import { requireAdminOrResponse } from "@/lib/session";
import { notifyUser } from "@/lib/notify";
import { sendEmail } from "@/lib/email";

type Ctx = { params: Promise<{ kind: string; id: string }> };

type Kind = "brand" | "creator";

const DECISIONS = new Set(["APPROVE", "REJECT"]);

// PostgREST hands back a `returns jsonb` result already parsed, but depending on
// client/version it can arrive as a JSON string (or an array). Normalise once so
// both `status` and `applicantEmail` are read from the same shape — reading the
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

function decisionSubject(kind: Kind, decision: "APPROVE" | "REJECT", feedback: string): string {
  const noun = kind === "brand" ? "brand application" : "creator application";
  if (decision === "APPROVE") return `Your Getnayi ${noun} was approved`;
  if (feedback.trim()) return `Your Getnayi ${noun} needs changes`;
  return `Your Getnayi ${noun} reviewed`;
}

function decisionBody(kind: Kind, decision: "APPROVE" | "REJECT", feedback: string): string {
  if (decision === "APPROVE") {
    return kind === "brand"
      ? "Your brand account is ready. Complete your brand profile to start posting deals."
      : "Your creator account is ready. You can now upload videos and post deals.";
  }
  const reason = feedback.trim();
  return reason
    ? `Your application needs changes: ${reason}`
    : "Your application was reviewed. Check your account for next steps.";
}

function decisionHtml(subject: string, body: string): string {
  return `<!doctype html><html><body style="margin:0;padding:24px;background:#000000;font-family:ui-sans-serif,system-ui,sans-serif;color:#FFFFFF;"><div style="max-width:520px;margin:0 auto;"><h1 style="font-size:18px;font-weight:600;margin:0 0 12px;">${subject}</h1><p style="color:rgba(255,255,255,.72);font-size:15px;line-height:1.5;margin:0;">${body}</p></div></body></html>`;
}

export async function POST(request: NextRequest, { params }: Ctx) {
  try {
    const auth = await requireAdminOrResponse(request);
    if ("error" in auth) return auth.error;
    const adminUserId = auth.user.id;
    const admin = createAdminClient();
    const { kind, id } = await params;
    if (kind !== "brand" && kind !== "creator") {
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

    let rpcName: "review_brand_application" | "approve_creator_application" | "reject_creator_application";
    if (kind === "brand") {
      rpcName = "review_brand_application";
    } else if (decision === "APPROVE") {
      rpcName = "approve_creator_application";
    } else {
      rpcName = "reject_creator_application";
    }

    const { data, error: rpcError } =
      rpcName === "review_brand_application"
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
      if (/feedback is required/i.test(message)) {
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

    await logAdminAction({
      action: `application.${kind}.review`,
      resourceType: kind === "brand" ? "BrandApplication" : "CreatorApplication",
      resourceId: id,
      after: { decision, feedback: feedback || null },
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
        await notifyUser({
          userId: resultUserId,
          type: "ACCOUNT_UPDATE",
          title:
            decision === "APPROVE"
              ? "Creator application approved"
              : "Creator application reviewed",
          body:
            decision === "APPROVE"
              ? "Your creator application was approved. Your creator account is ready."
              : `Your creator application needs changes: ${feedback}`.slice(0, 500),
          data: { kind: "creator_application", applicationId: id, decision },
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
        html: decisionHtml(subject, decisionBody(kind, decision, feedback)),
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
