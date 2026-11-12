import { NextRequest, NextResponse } from "next/server";
import { adminError } from "@/lib/api-error";
import { createAdminClient } from "@/lib/supabase/admin";
import { requireAdminWithRateLimit } from "@/lib/session";
import { logAdminAction } from "@/lib/audit";

const SEVERITIES = ["critical", "high", "medium", "low"] as const;
const STATUSES = ["open", "in_progress", "resolved", "closed"] as const;

export async function GET(request: NextRequest) {
  try {
    const auth = await requireAdminWithRateLimit(request);
    if ("error" in auth) return auth.error;
    const admin = createAdminClient();
    const { searchParams } = new URL(request.url);
    const status = searchParams.get("status");

    let query = (admin as any)
      .from("admin_incidents")
      .select("id, title, severity, status, affected_services, summary, owner_id, created_by, created_at, updated_at, resolved_at", { count: "exact" })
      .order("created_at", { ascending: false })
      .limit(200);

    if (status && status !== "all") query = query.eq("status", status);

    const { data, error, count } = await query;
    if (error) throw error;

    const rows = (data ?? []).map((r: any) => ({
      id: r.id,
      title: r.title,
      severity: r.severity,
      status: r.status,
      affectedServices: r.affected_services ?? [],
      summary: r.summary ?? null,
      ownerId: r.owner_id,
      createdBy: r.created_by,
      createdAt: r.created_at,
      updatedAt: r.updated_at,
      resolvedAt: r.resolved_at,
    }));

    return NextResponse.json({ incidents: rows, total: count ?? rows.length });
  } catch (error) {
    console.error("Admin incidents API error:", error);
    return adminError(request, "Failed to fetch incidents", 500);
  }
}

export async function POST(request: NextRequest) {
  try {
    const auth = await requireAdminWithRateLimit(request);
    if ("error" in auth) return auth.error;
    const admin = createAdminClient();
    const body = await request.json().catch(() => ({}));

    const title = String(body.title ?? "").trim();
    if (title.length < 3 || title.length > 200) {
      return adminError(request, "Title must be 3-200 characters", 400);
    }
    const severity = String(body.severity ?? "medium").toLowerCase();
    if (!SEVERITIES.includes(severity as any)) {
      return adminError(request, "Invalid severity", 400);
    }
    const affectedServices = Array.isArray(body.affectedServices)
      ? body.affectedServices.map((s: unknown) => String(s).trim()).filter(Boolean).slice(0, 20)
      : [];
    const summary = typeof body.summary === "string" && body.summary.trim() ? body.summary.trim().slice(0, 2000) : null;

    const { data, error } = await (admin as any)
      .from("admin_incidents")
      .insert({ title, severity, status: "open", affected_services: affectedServices, summary, created_by: auth.user.id })
      .select("id")
      .single();
    if (error) throw error;

    await logAdminAction({
      action: "incident.create",
      resourceType: "admin_incidents",
      resourceId: data.id,
      after: { title, severity, affectedServices },
      request,
    });

    return NextResponse.json({ id: data.id }, { status: 201 });
  } catch (error) {
    console.error("Admin incident create error:", error);
    return adminError(request, "Failed to create incident", 500);
  }
}

export async function PATCH(request: NextRequest) {
  try {
    const auth = await requireAdminWithRateLimit(request);
    if ("error" in auth) return auth.error;
    const admin = createAdminClient();
    const body = await request.json().catch(() => ({}));
    const id = String(body.id ?? "").trim();
    if (!id) return adminError(request, "id is required", 400);

    const patch: Record<string, unknown> = {};
    if (typeof body.status === "string") {
      const status = body.status.toLowerCase();
      if (!STATUSES.includes(status as any)) return adminError(request, "Invalid status", 400);
      patch.status = status;
      patch.resolved_at = status === "resolved" || status === "closed" ? new Date().toISOString() : null;
    }
    if (typeof body.severity === "string") {
      const severity = body.severity.toLowerCase();
      if (!SEVERITIES.includes(severity as any)) return adminError(request, "Invalid severity", 400);
      patch.severity = severity;
    }
    if (typeof body.ownerId === "string" && body.ownerId.trim()) patch.owner_id = body.ownerId.trim();
    if (body.ownerId === null) patch.owner_id = null;
    if (typeof body.summary === "string") patch.summary = body.summary.trim().slice(0, 2000) || null;

    if (Object.keys(patch).length === 0) return adminError(request, "Nothing to update", 400);
    patch.updated_at = new Date().toISOString();

    const { data: before } = await (admin as any).from("admin_incidents").select("status, severity, owner_id").eq("id", id).maybeSingle();
    const { data: updated, error } = await (admin as any).from("admin_incidents").update(patch).eq("id", id).select("id");
    if (error) throw error;
    if (!updated || updated.length === 0) return adminError(request, "Incident not found", 404);

    await logAdminAction({
      action: "incident.update",
      resourceType: "admin_incidents",
      resourceId: id,
      before: before ?? undefined,
      after: patch,
      request,
    });

    return NextResponse.json({ ok: true });
  } catch (error) {
    console.error("Admin incident update error:", error);
    return adminError(request, "Failed to update incident", 500);
  }
}
