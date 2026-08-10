import { NextRequest, NextResponse } from "next/server";
import { logAdminAction } from "@/lib/audit";
import { createAdminClient } from "@/lib/supabase/admin";
import { requireAdminOrResponse } from "@/lib/session";
import { isInSet, USER_ROLES } from "@/lib/validate";

export async function GET(request: NextRequest) {
  try {
    const auth = await requireAdminOrResponse(request);
    if ("error" in auth) return auth.error;
    const admin = createAdminClient();
    const { searchParams } = new URL(request.url);
    const q = searchParams.get("q")?.toLowerCase();
    const suspended = searchParams.get("suspended");

    let query = admin
      .from("User")
      .select("id, name, username, email, role, isVerified, isAdmin, followerCount, videoCount, createdAt")
      .order("createdAt", { ascending: false })
      .limit(200);
    if (suspended === "true") query = query.eq("role", "SUSPENDED");
    else if (suspended === "false") query = query.neq("role", "SUSPENDED");

    const { data: users, error } = await query;
    if (error) throw error;

    const rows = (users ?? [])
      .map((u) => ({
        id: u.id,
        name: u.name || u.username,
        handle: `@${u.username}`,
        email: u.email,
        role: u.role.toLowerCase(),
        status: u.role === "SUSPENDED" ? "suspended" : "active",
        isVerified: u.isVerified,
        isAdmin: u.isAdmin,
        followers: u.followerCount ?? 0,
        videos: u.videoCount ?? 0,
        joined: u.createdAt ? new Date(u.createdAt).toLocaleDateString("en-IN", { day: "numeric", month: "short", year: "numeric" }) : "",
      }))
      .filter(
        (u) => !q || u.name.toLowerCase().includes(q) || u.handle.toLowerCase().includes(q) || u.email.toLowerCase().includes(q)
      );

    return NextResponse.json({ users: rows, total: rows.length });
  } catch (error) {
    console.error("Admin users API error:", error);
    return NextResponse.json({ error: "Failed to fetch users" }, { status: 500 });
  }
}

export async function PATCH(request: NextRequest) {
  try {
    const auth = await requireAdminOrResponse(request);
    if ("error" in auth) return auth.error;
    const admin = createAdminClient();
    const { id, role, isVerified } = await request.json();
    if (!id) return NextResponse.json({ error: "id is required" }, { status: 400 });
    const patch: Record<string, unknown> = {};
    if (role !== undefined) {
      if (!isInSet(role, USER_ROLES)) {
        return NextResponse.json({ error: "Invalid role" }, { status: 400 });
      }
      const normalized = role.toUpperCase();
      if (normalized === "ADMIN") {
        return NextResponse.json(
          { error: "Promotions require two-admin approval — use the /promotions workflow" },
          { status: 400 }
        );
      }
      patch.role = normalized;
    }
    if (isVerified !== undefined) {
      if (typeof isVerified !== "boolean") {
        return NextResponse.json({ error: "isVerified must be a boolean" }, { status: 400 });
      }
      patch.isVerified = isVerified;
    }
    const { data: before } = await admin.from("User").select("role, isVerified").eq("id", id).maybeSingle();
    const { error } = await admin.from("User").update(patch).eq("id", id);
    if (error) throw error;
    await logAdminAction({
      action: "user.update",
      resourceType: "User",
      resourceId: id,
      before: { role: before?.role, isVerified: before?.isVerified },
      after: { role: patch.role, isVerified: patch.isVerified },
      request,
    });
    return NextResponse.json({ ok: true });
  } catch (error) {
    console.error("Admin user update error:", error);
    return NextResponse.json({ error: "Failed to update user" }, { status: 500 });
  }
}
