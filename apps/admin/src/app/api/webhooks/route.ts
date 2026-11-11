import { NextRequest, NextResponse } from "next/server";
import { adminError } from "@/lib/api-error";
import { createAdminClient } from "@/lib/supabase/admin";
import { requireAdminWithRateLimit } from "@/lib/session";
import { clampInt, clampLimit } from "@/lib/validate";
import { logAdminAction } from "@/lib/audit";
import type { Database } from "@/types/database.types";

export async function GET(request: NextRequest) {
  try {
    const auth = await requireAdminWithRateLimit(request);
    if ("error" in auth) return auth.error;
    const admin = createAdminClient();
    const { searchParams } = new URL(request.url);
    const resolvedParam = searchParams.get("resolved");
    const source = searchParams.get("source");
    const q = searchParams.get("q")?.toLowerCase();
    const page = clampInt(searchParams.get("page"), 1);
    const limit = clampLimit(searchParams.get("limit"), 100, 50);
    const offset = (page - 1) * limit;

    let query = admin
      .from("webhook_events")
      .select(`id, source, payload, error_message, resolved, fingerprint, created_at`, { count: "exact" })
      .order("created_at", { ascending: false })
      .range(offset, offset + limit - 1);

    if (resolvedParam && resolvedParam !== "all") {
      const v = resolvedParam.toLowerCase();
      if (v === "true" || v === "resolved" || v === "1") query = query.eq("resolved", true);
      else if (v === "false" || v === "unresolved" || v === "0") query = query.eq("resolved", false);
    }

    if (q) {
      const escaped = q.replace(/[%_\\]/g, "\\$&").replace(/[,"()]/g, "");
      query = query.or(`source.ilike.%${escaped}%,error_message.ilike.%${escaped}%,fingerprint.ilike.%${escaped}%`);
    }

    if (source && source !== "all") {
      query = query.eq("source", source);
    }

    const { data: events, count, error } = await query;
    if (error) throw error;

    let rows = (events ?? []).map((e: any) => ({
      id: e.id,
      source: e.source,
      payload: e.payload,
      error_message: e.error_message,
      errorMessage: e.error_message,
      resolved: Boolean(e.resolved),
      fingerprint: e.fingerprint ?? null,
      created_at: e.created_at,
      createdAt: e.created_at,
      createdAtLabel: e.created_at ? new Date(e.created_at).toLocaleDateString("en-IN", { day: "numeric", month: "short", hour: "2-digit", minute: "2-digit" }) : "",
    }));

    return NextResponse.json({
      events: rows,
      webhook_events: rows,
      total: count ?? rows.length,
      page,
      limit,
    });
  } catch (error) {
    console.error("Admin webhooks API error:", error);
    return adminError(request, "Failed to fetch webhook events", 500);
  }
}

export async function PATCH(request: NextRequest) {
  try {
    const auth = await requireAdminWithRateLimit(request);
    if ("error" in auth) return auth.error;
    const admin = createAdminClient();
    const body = await request.json();
    const id = body.id ?? body.eventId;
    if (!id) return adminError(request, "id is required", 400);

    let nextResolved: boolean | null = null;
    if (typeof body.resolved === "boolean") nextResolved = body.resolved;
    else if (typeof body.resolved === "string") {
      const v = body.resolved.toLowerCase();
      if (v === "true" || v === "resolved") nextResolved = true;
      else if (v === "false" || v === "unresolved") nextResolved = false;
    }
    if (nextResolved === null) {
      if (body.action === "retry") nextResolved = false;
      else nextResolved = true;
    }

    const { data: before } = await admin.from("webhook_events").select("resolved, error_message").eq("id", id).maybeSingle();
    const update: Database["public"]["Tables"]["webhook_events"]["Update"] = { resolved: nextResolved };
    if (nextResolved === true && before?.error_message) {
      update.error_message = null;
    }
    if (body.action === "retry" && nextResolved === false) {
      update.error_message = null;
    }
    const { error } = await admin.from("webhook_events").update(update).eq("id", id);
    if (error) throw error;

    await logAdminAction({
      action: body.action === "retry" ? "webhook.retry" : "webhook.resolve",
      resourceType: "webhook_events",
      resourceId: id,
      before: { resolved: before?.resolved },
      after: { resolved: nextResolved },
      request,
    });

    return NextResponse.json({ ok: true, resolved: nextResolved });
  } catch (error) {
    console.error("Admin webhook update error:", error);
    return adminError(request, "Failed to update webhook event", 500);
  }
}
