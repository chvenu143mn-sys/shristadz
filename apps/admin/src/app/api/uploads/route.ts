import { NextRequest, NextResponse } from "next/server";
import { createAdminClient } from "@/lib/supabase/admin";
import { requireAdminOrResponse } from "@/lib/session";
import { logAdminAction } from "@/lib/audit";

export async function GET(request: NextRequest) {
  try {
    const auth = await requireAdminOrResponse(request);
    if ("error" in auth) return auth.error;
    const admin = createAdminClient();
    const { searchParams } = new URL(request.url);
    const status = searchParams.get("status");
    const q = searchParams.get("q")?.toLowerCase();
    const page = Math.max(1, parseInt(searchParams.get("page") ?? "1", 10) || 1);
    const limitRaw = parseInt(searchParams.get("limit") ?? "20", 10) || 20;
    const limit = Math.min(100, Math.max(1, limitRaw));
    const offset = (page - 1) * limit;

    let query = admin
      .from("VideoUpload")
      .select(`guid, userId, status, createdAt`, { count: "exact" })
      .order("createdAt", { ascending: false })
      .range(offset, offset + limit - 1);

    if (status && status !== "all") {
      query = query.eq("status", status.toLowerCase());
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
        handle: user ? `@${user.username}` : "—",
        email: user?.email ?? "—",
        status: String(u.status ?? "pending").toLowerCase(),
        createdAt: u.createdAt,
        createdAtLabel: u.createdAt ? new Date(u.createdAt).toLocaleDateString("en-IN", { day: "numeric", month: "short", year: "numeric" }) : "",
      };
    });

    if (q) {
      rows = rows.filter((r: any) => r.guid.toLowerCase().includes(q) || r.displayName.toLowerCase().includes(q) || r.handle.toLowerCase().includes(q) || r.email.toLowerCase().includes(q));
    }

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
    return NextResponse.json({ error: "Failed to fetch uploads" }, { status: 500 });
  }
}

export async function PATCH(request: NextRequest) {
  try {
    const auth = await requireAdminOrResponse(request);
    if ("error" in auth) return auth.error;
    const admin = createAdminClient();
    const { guid, status } = await request.json();
    if (!guid || !status) return NextResponse.json({ error: "guid and status are required" }, { status: 400 });
    const normalized = String(status).toLowerCase();
    if (!["pending", "used"].includes(normalized)) {
      return NextResponse.json({ error: "Invalid status" }, { status: 400 });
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
    return NextResponse.json({ error: "Failed to update upload" }, { status: 500 });
  }
}
