import { NextResponse } from "next/server";
import { adminError } from "@/lib/api-error";
import { createAdminClient } from "@/lib/supabase/admin";
import { requireAdminWithRateLimit } from "@/lib/session";
import { logAdminAction } from "@/lib/audit";
import type { Database } from "@/types/database.types";

const SEVERITIES = ["MINOR", "IMPORTANT", "MATERIAL", "CRITICAL"];
const ACTIONS = ["SUBMIT_REVIEW", "APPROVE", "REJECT", "PUBLISH", "ARCHIVE"] as const;
type WorkflowAction = (typeof ACTIONS)[number];

export async function POST(request: Request, { params }: { params: Promise<{ id: string }> }) {
  try {
    const auth = await requireAdminWithRateLimit(request);
    if ("error" in auth) return auth.error;

    const { id } = await params;
    const body = await request.json().catch(() => null);
    const action = body?.action as WorkflowAction | undefined;

    if (!action || !ACTIONS.includes(action)) {
      return adminError(request, "Valid workflow action required", 400);
    }

    const admin = createAdminClient();
    const actorId = auth.user.id;

    const { data: version, error: fetchError } = await admin
      .from("legal_document_versions")
      .select("id, document_id, version, status, content, change_severity, requires_notification, requires_reacceptance")
      .eq("id", id)
      .single();
    if (fetchError) {
      return adminError(request, "Version not found", 404);
    }

    const rpcArgs: Record<string, unknown> = { p_version_id: id, p_actor_id: actorId };

    if (action === "PUBLISH") {
      if ((version.content ?? "").trim().length < 200) {
        return adminError(request, "Refusing to publish: draft content is too short (at least 200 characters)", 400);
      }
      if (body?.effectiveAt) rpcArgs.p_effective_at = body.effectiveAt;
      if (Array.isArray(body?.channels)) rpcArgs.p_channels = body.channels;
    }

    const rpcName: Record<WorkflowAction, "submit_review_legal_version" | "approve_legal_version" | "reject_legal_version" | "publish_legal_version" | "archive_legal_version"> = {
      SUBMIT_REVIEW: "submit_review_legal_version",
      APPROVE: "approve_legal_version",
      REJECT: "reject_legal_version",
      PUBLISH: "publish_legal_version",
      ARCHIVE: "archive_legal_version",
    };

    const { data: result, error: rpcError } =
      action === "PUBLISH"
        ? await admin.rpc("publish_legal_version", {
            p_version_id: id,
            p_actor_id: actorId,
            ...(typeof rpcArgs.p_effective_at === "string" ? { p_effective_at: rpcArgs.p_effective_at } : {}),
            ...(Array.isArray(rpcArgs.p_channels)
              ? { p_channels: rpcArgs.p_channels.filter((c): c is string => typeof c === "string") }
              : {}),
          })
        : await admin.rpc(rpcName[action], { p_version_id: id, p_actor_id: actorId });

    if (rpcError) {
      const message = String(rpcError.message ?? "Workflow action failed");
      return NextResponse.json(
        { error: message, hint: message.includes("transition") ? "This status transition is not allowed for the current state." : undefined },
        { status: 400 }
      );
    }

    await logAdminAction({
      action: `LEGAL_${action}`,
      resourceType: "legal_document_versions",
      resourceId: id,
      before: { status: version.status },
      after: typeof result === "object" && result !== null ? (result as Record<string, unknown>) : { status: action === "REJECT" ? "DRAFT" : action },
      request,
    });

    return NextResponse.json({ ok: true, result });
  } catch (error) {
    console.error("Admin legal transition error:", error);
    return adminError(request, "Failed to run workflow action", 500);
  }
}

export async function PATCH(request: Request, { params }: { params: Promise<{ id: string }> }) {
  try {
    const auth = await requireAdminWithRateLimit(request);
    if ("error" in auth) return auth.error;

    const { id } = await params;
    const body = await request.json().catch(() => null);
    const action = body?.action as "CREATE_VERSION" | "UPDATE_DRAFT" | undefined;

    if (action === "CREATE_VERSION") {
      return createVersion(id, body, auth.user.id, request);
    }

    const admin = createAdminClient();
    const { data: current, error: fetchError } = await admin
      .from("legal_document_versions")
      .select("status")
      .eq("id", id)
      .single();
    if (fetchError) {
      return adminError(request, "Version not found", 404);
    }
    if (current.status !== "DRAFT") {
      return adminError(request, "Only DRAFT versions can be edited", 400);
    }

    const patch: Database["public"]["Tables"]["legal_document_versions"]["Update"] = {};
    if (typeof body?.content === "string") {
      const content = body.content.trim();
      if (content.length < 1) return adminError(request, "Content is required", 400);
      patch.content = content;
    }
    if (typeof body?.changeSummary === "string") patch.change_summary = body.changeSummary.trim() || null;
    if (SEVERITIES.includes(body?.changeSeverity)) patch.change_severity = body.changeSeverity;
    if (typeof body?.requiresNotification === "boolean") patch.requires_notification = body.requiresNotification;
    if (typeof body?.requiresReacceptance === "boolean") patch.requires_reacceptance = body.requiresReacceptance;

    if (Object.keys(patch).length === 0) {
      return adminError(request, "No editable fields provided", 400);
    }

    const { data: updated, error } = await admin
      .from("legal_document_versions")
      .update(patch)
      .eq("id", id)
      .select("id, version, status, change_severity, requires_notification, requires_reacceptance")
      .single();
    if (error) throw error;

    await logAdminAction({
      action: "UPDATE_LEGAL_VERSION",
      resourceType: "legal_document_versions",
      resourceId: id,
      after: patch,
      request,
    });

    return NextResponse.json({ version: updated });
  } catch (error) {
    console.error("Admin legal version update error:", error);
    return adminError(request, "Failed to update version", 500);
  }
}

async function createVersion(documentId: string, body: unknown, actorId: string, request: Request) {
  const content = typeof (body as Record<string, unknown>)?.content === "string" ? String((body as Record<string, unknown>).content).trim() : "";
  const changeSeverity = SEVERITIES.includes((body as Record<string, unknown>)?.changeSeverity as string)
    ? String((body as Record<string, unknown>).changeSeverity)
    : "MINOR";
  const requiresNotification = (body as Record<string, unknown>)?.requiresNotification !== false;
  const requiresReacceptance = (body as Record<string, unknown>)?.requiresReacceptance === true;

  if (!content || content.length < 200) {
    return adminError(request, "Draft content must be provided (at least 200 characters)", 400);
  }

  const admin = createAdminClient();

  const { data: doc, error: docError } = await admin
    .from("legal_documents")
    .select("id, title")
    .eq("id", documentId)
    .single();
  if (docError) {
    return adminError(request, "Document not found", 404);
  }

  const { data: latest, error: latestError } = await admin
    .from("legal_document_versions")
    .select("major_version, minor_version")
    .eq("document_id", documentId)
    .order("major_version", { ascending: false })
    .order("minor_version", { ascending: false })
    .limit(1)
    .single();
  if (latestError && latestError.code !== "PGRST116") throw latestError;

  const major = latest ? latest.major_version : 1;
  const minor = latest ? latest.minor_version : 0;
  const bumpMajor = changeSeverity === "MATERIAL" || changeSeverity === "CRITICAL";
  const nextMajor = bumpMajor ? major + 1 : major;
  const nextMinor = bumpMajor ? 0 : minor + 1;

  const { data: version, error: insertError } = await admin
    .from("legal_document_versions")
    .insert({
      document_id: documentId,
      major_version: nextMajor,
      minor_version: nextMinor,
      content,
      change_summary: typeof (body as Record<string, unknown>)?.changeSummary === "string" ? String((body as Record<string, unknown>).changeSummary).trim() : null,
      change_severity: changeSeverity,
      status: "DRAFT",
      requires_notification: requiresNotification,
      requires_reacceptance: requiresReacceptance,
      created_by: actorId,
    })
    .select("id, version, status, change_severity")
    .single();
  if (insertError) throw insertError;

  await logAdminAction({
    action: "CREATE_LEGAL_VERSION",
    resourceType: "legal_document_versions",
    resourceId: version.id,
    after: { documentId, version: version.version, changeSeverity, requiresNotification, requiresReacceptance },
    request,
  });

  return NextResponse.json({ version }, { status: 201 });
}
