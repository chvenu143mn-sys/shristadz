import { NextRequest, NextResponse } from "next/server";
import { logAdminAction } from "@/lib/audit";
import { createAdminClient } from "@/lib/supabase/admin";
import { requireAdminOrResponse } from "@/lib/session";

export async function GET(request: NextRequest) {
  try {
    const auth = await requireAdminOrResponse(request);
    if ("error" in auth) return auth.error;
    const admin = createAdminClient();
    const { searchParams } = new URL(request.url);
    const q = searchParams.get("q")?.toLowerCase();

    const { data: users, error } = await admin
      .from("User")
      .select(`
        id, name, username, role, isVerified, followerCount, videoCount, createdAt,
        creatorProfile:CreatorProfile(displayName, tagline)
      `)
      .eq("role", "CREATOR")
      .order("followerCount", { ascending: false })
      .limit(200);
    if (error) throw error;

    const rows = (users ?? [])
      .map((u: any) => {
        const profile = Array.isArray(u.creatorProfile) ? u.creatorProfile?.[0] : u.creatorProfile;
        return {
          id: u.id,
          name: profile?.displayName || u.name || u.username,
          handle: `@${u.username}`,
          followers: u.followerCount ?? 0,
          videos: u.videoCount ?? 0,
          status: u.role === "SUSPENDED" ? "suspended" : "active",
          verified: u.isVerified,
          joined: u.createdAt ? new Date(u.createdAt).toLocaleDateString("en-IN", { day: "numeric", month: "short", year: "numeric" }) : "",
        };
      })
      .filter((c) => !q || c.name.toLowerCase().includes(q) || c.handle.toLowerCase().includes(q));

    return NextResponse.json({ creators: rows, total: rows.length });
  } catch (error) {
    console.error("Admin creators API error:", error);
    return NextResponse.json({ error: "Failed to fetch creators" }, { status: 500 });
  }
}

export async function PATCH(request: NextRequest) {
  try {
    const auth = await requireAdminOrResponse(request);
    if ("error" in auth) return auth.error;
    const admin = createAdminClient();
    const { id, isVerified } = await request.json();
    if (!id) return NextResponse.json({ error: "id is required" }, { status: 400 });
    if (typeof isVerified !== "boolean") {
      return NextResponse.json({ error: "isVerified must be a boolean" }, { status: 400 });
    }
    const { data: before } = await admin.from("User").select("isVerified").eq("id", id).maybeSingle();
    const { error } = await admin.from("User").update({ isVerified }).eq("id", id);
    if (error) throw error;
    await logAdminAction({
      action: "user.verify.update",
      resourceType: "User",
      resourceId: id,
      before: { isVerified: before?.isVerified },
      after: { isVerified },
      request,
    });
    return NextResponse.json({ ok: true });
  } catch (error) {
    console.error("Admin creator update error:", error);
    return NextResponse.json({ error: "Failed to update creator" }, { status: 500 });
  }
}
