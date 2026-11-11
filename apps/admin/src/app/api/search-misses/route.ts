import { NextRequest, NextResponse } from "next/server";
import { adminError } from "@/lib/api-error";
import { createAdminClient } from "@/lib/supabase/admin";
import { requireAdminWithRateLimit } from "@/lib/session";
import { clampInt, clampLimit } from "@/lib/validate";
import { logAdminAction } from "@/lib/audit";

export async function GET(request: NextRequest) {
  try {
    const auth = await requireAdminWithRateLimit(request);
    if ("error" in auth) return auth.error;
    const admin = createAdminClient();
    const { searchParams } = new URL(request.url);
    const resolvedParam = searchParams.get("resolved");
    const q = searchParams.get("q")?.trim() ?? "";
    const page = clampInt(searchParams.get("page"), 1);
    const limit = clampLimit(searchParams.get("limit"), 100, 50);
    const offset = (page - 1) * limit;

    let query = admin
      .from("search_misses")
      .select("id, query, user_id, result_count, resolved_at, created_at", { count: "exact" })
      .order("created_at", { ascending: false })
      .range(offset, offset + limit - 1);

    if (resolvedParam && resolvedParam !== "all") {
      const v = resolvedParam.toLowerCase();
      if (v === "true" || v === "resolved" || v === "1") query = query.not("resolved_at", "is", null);
      else if (v === "false" || v === "unresolved" || v === "0") query = query.is("resolved_at", null);
    }

    if (q) {
      const escaped = q.replace(/[%_\\]/g, "\\$&");
      query = query.ilike("query", `%${escaped}%`);
    }

    const { data, count, error } = await query;
    if (error) throw error;

    const userIds = [...new Set((data ?? []).map((r: any) => r.user_id).filter(Boolean))];
    const users: Record<string, { id: string; name: string | null; username: string; email: string | null; image: string | null }> = {};
    if (userIds.length > 0) {
      const { data: profiles } = await admin.from("User").select("id, name, username, email, image").in("id", userIds);
      for (const p of profiles ?? []) {
        users[(p as any).id] = p as any;
      }
    }

    const rows = (data ?? []).map((r: any) => {
      const u = r.user_id ? users[r.user_id] : null;
      return {
        id: r.id,
        query: r.query,
        result_count: r.result_count ?? 0,
        resultCount: r.result_count ?? 0,
        user_id: r.user_id ?? null,
        userId: r.user_id ?? null,
        user: u ?? null,
        userLabel: u ? u.name || u.username || u.email || "Unknown" : null,
        displayName: u ? u.name || u.username || "Unknown" : "Anonymous",
        handle: u ? `@${u.username}` : " - ",
        resolved: r.resolved_at !== null,
        resolved_at: r.resolved_at,
        resolvedAt: r.resolved_at,
        created_at: r.created_at,
        createdAt: r.created_at,
        createdAtLabel: r.created_at
          ? new Date(r.created_at).toLocaleDateString("en-IN", { day: "numeric", month: "short", hour: "2-digit", minute: "2-digit" })
          : "",
      };
    });

    return NextResponse.json({
      misses: rows,
      search_misses: rows,
      total: count ?? rows.length,
      page,
      limit,
    });
  } catch (error) {
    console.error("Admin search-misses API error:", error);
    return adminError(request, "Failed to fetch search misses", 500);
  }
}

export async function PATCH(request: NextRequest) {
  try {
    const auth = await requireAdminWithRateLimit(request);
    if ("error" in auth) return auth.error;
    const admin = createAdminClient();
    const body = await request.json();
    const id = body.id ?? body.missId ?? body.searchMissId;
    if (id === undefined || id === null || String(id).trim() === "") {
      return adminError(request, "id is required", 400);
    }

    let nextResolved: boolean | null = null;
    if (typeof body.resolved === "boolean") nextResolved = body.resolved;
    else if (typeof body.resolved === "string") {
      const v = body.resolved.toLowerCase();
      if (v === "true" || v === "resolved" || v === "1") nextResolved = true;
      else if (v === "false" || v === "unresolved" || v === "0") nextResolved = false;
    }
    if (nextResolved === null && typeof body.action === "string") {
      const a = body.action.toLowerCase();
      if (a === "resolve" || a === "resolved") nextResolved = true;
      else if (a === "reopen" || a === "unresolve" || a === "unresolved") nextResolved = false;
    }
    if (nextResolved === null) {
      return adminError(request, "resolved is required (boolean)", 400);
    }

    const { data: before } = await admin.from("search_misses").select("resolved_at").eq("id", id).maybeSingle();
    const nextResolvedAt = nextResolved ? new Date().toISOString() : null;
    const resolutionReason = typeof body.reason === "string" && body.reason.trim() ? body.reason.trim().slice(0, 500) : null;
    const { error } = await admin.from("search_misses").update({ resolved_at: nextResolvedAt }).eq("id", id);
    if (error) throw error;

    await logAdminAction({
      action: nextResolved ? "search_miss.resolve" : "search_miss.reopen",
      resourceType: "search_misses",
      resourceId: String(id),
      before: { resolved_at: (before as any)?.resolved_at ?? null },
      after: { resolved_at: nextResolvedAt, reason: resolutionReason },
      request,
    });

    return NextResponse.json({ ok: true, resolved: nextResolved, resolved_at: nextResolvedAt });
  } catch (error) {
    console.error("Admin search-miss update error:", error);
    return adminError(request, "Failed to update search miss", 500);
  }
}
