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
    const status = searchParams.get("status");
    const q = searchParams.get("q")?.toLowerCase();
    const page = clampInt(searchParams.get("page"), 1);
    const limit = clampLimit(searchParams.get("limit"), 100, 20);
    const offset = (page - 1) * limit;

    let query = admin
      .from("VideoUpload")
      .select(`guid, userId, status, createdAt`, { count: "exact" })
      .order("createdAt", { ascending: false })
      .range(offset, offset + limit - 1);

    if (status && status !== "all") {
      query = query.eq("status", status.toLowerCase());
    }

    // F-list: apply the text filter server-side before pagination instead of
    // filtering only the current page after .range().
    let userIdFilter: string[] | null = null;
    if (q) {
      const escaped = q.replace(/[%_\\]/g, "\\$&").replace(/[,"()]/g, "");
      const { data: matched } = await admin
        .from("User")
        .select("id")
        .or(`name.ilike.%${escaped}%,username.ilike.%${escaped}%,email.ilike.%${escaped}%`)
        .limit(500);
      if (matched) userIdFilter = matched.map((u: any) => u.id);
    }

    if (userIdFilter && userIdFilter.length === 0) {
      const { count: unresolvedCount } = await admin
        .from("webhook_events")
        .select("id", { count: "exact", head: true })
        .eq("resolved", false);
      return NextResponse.json({
        uploads: [],
        total: 0,
        page,
        limit,
        stats: { unresolvedCount: unresolvedCount ?? 0 },
      });
    }

    if (userIdFilter) {
      query = query.in("userId", userIdFilter);
    }

    const [{ data: uploads, count, error }, { count: unresolvedCount }] = await Promise.all([
      query,
      admin.from("webhook_events").select("id", { count: "exact", head: true }).eq("resolved", false),
    ]);

    if (error) throw error;

    const userIds = [...new Set((uploads ?? []).map((u: any) => u.userId).filter(Boolean))];
    const users: Record<string, { id: string; name: string | null; username: string; email: string | null; image: string | null }> = {};
    if (userIds.length > 0) {
      const { data: profiles } = await admin.from("User").select("id, name, username, email, image").in("id", userIds);
      for (const p of profiles ?? []) {
        users[p.id] = p as any;
      }
    }

    let rows = (uploads ?? []).map((u: any) => {
      const user = users[u.userId];
      return {
        guid: u.guid,
        userId: u.userId,
        user: user ? { id: user.id, name: user.name, username: user.username, email: user.email, image: user.image } : null,
        displayName: user?.name || user?.username || "Unknown",
        handle: user ? `@${user.username}` : " - ",
        email: user?.email ?? " - ",
        status: String(u.status ?? "pending").toLowerCase(),
        createdAt: u.createdAt,
        createdAtLabel: u.createdAt ? new Date(u.createdAt).toLocaleDateString("en-IN", { day: "numeric", month: "short", year: "numeric" }) : "",
      };
    });

    return NextResponse.json({
      uploads: rows,
      total: count ?? rows.length,
      page,
      limit,
      stats: { unresolvedCount: unresolvedCount ?? 0 },
      unresolvedCount: unresolvedCount ?? 0,
    });
  } catch (error) {
    console.error("Admin uploads API error:", error);
    return adminError(request, "Failed to fetch uploads", 500);
  }
}

export async function PATCH(request: NextRequest) {
  try {
    const auth = await requireAdminWithRateLimit(request);
    if ("error" in auth) return auth.error;
    const admin = createAdminClient();
    const { guid, status } = await request.json();
    if (!guid || !status) return adminError(request, "guid and status are required", 400);
    const normalized = String(status).toLowerCase();
    if (!["pending", "used"].includes(normalized)) {
      return adminError(request, "Invalid status", 400);
    }
    const { data: before } = await admin.from("VideoUpload").select("status").eq("guid", guid).maybeSingle();
    const { error } = await admin.from("VideoUpload").update({ status: normalized }).eq("guid", guid);
    if (error) throw error;
    await logAdminAction({
      action: "video_upload.status.update",
      resourceType: "VideoUpload",
      resourceId: guid,
      before: { status: before?.status },
      after: { status: normalized },
      request,
    });
    return NextResponse.json({ ok: true });
  } catch (error) {
    console.error("Admin upload update error:", error);
    return adminError(request, "Failed to update upload", 500);
  }
}
