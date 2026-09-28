import { NextRequest, NextResponse } from "next/server";
import { logAdminAction } from "@/lib/audit";
import { createAdminClient } from "@/lib/supabase/admin";
import { requireAdminOrResponse } from "@/lib/session";
import { notifyUser } from "@/lib/notify";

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
        brandProfile:BrandProfile(brandName, description, website, logo)
      `)
      .eq("role", "BRAND")
      .order("followerCount", { ascending: false })
      .limit(200);
    if (error) throw error;

    const rows = (users ?? [])
      .map((u: any) => {
        const profile = Array.isArray(u.brandProfile) ? u.brandProfile?.[0] : u.brandProfile;
        const name = profile?.brandName || u.name || u.username;
        return {
          id: u.id,
          name,
          handle: `@${u.username}`,
          website: profile?.website ?? "—",
          products: u.videoCount ?? 0,
          status: u.role === "SUSPENDED" ? "suspended" : "active",
          joined: u.createdAt ? new Date(u.createdAt).toLocaleDateString("en-IN", { day: "numeric", month: "short", year: "numeric" }) : "",
        };
      })
      .filter((b) => !q || b.name.toLowerCase().includes(q) || b.handle.toLowerCase().includes(q));

    return NextResponse.json({ brands: rows, total: rows.length });
  } catch (error) {
    console.error("Admin brands API error:", error);
    return NextResponse.json({ error: "Failed to fetch brands" }, { status: 500 });
  }
}

export async function PATCH(request: NextRequest) {
  try {
    const auth = await requireAdminOrResponse(request);
    if ("error" in auth) return auth.error;
    const admin = createAdminClient();
    const { id, status } = await request.json();
    if (!id || !status) return NextResponse.json({ error: "id and status are required" }, { status: 400 });
    if (status !== "suspended" && status !== "active") {
      return NextResponse.json({ error: "Invalid status" }, { status: 400 });
    }
    const role = status === "suspended" ? "SUSPENDED" : "BRAND";
    const { data: before } = await admin.from("User").select("role").eq("id", id).maybeSingle();
    const { error } = await admin.from("User").update({ role }).eq("id", id);
    if (error) throw error;
    await logAdminAction({
      action: "brand.status.update",
      resourceType: "User",
      resourceId: id,
      before: { role: before?.role },
      after: { role },
      request,
    });
    if (before?.role !== role) {
      if (role === "SUSPENDED") {
        await notifyUser({
          userId: id,
          type: "ACCOUNT_UPDATE",
          title: "Account suspended",
          body: "Your brand account has been suspended. You can't post or interact until it's reactivated.",
          data: { action: "suspended" },
        });
      } else if (before?.role === "SUSPENDED") {
        await notifyUser({
          userId: id,
          type: "ACCOUNT_UPDATE",
          title: "Account reactivated",
          body: "Your brand account has been reactivated. You can post and interact again.",
          data: { action: "reactivated" },
        });
      }
    }
    return NextResponse.json({ ok: true });
  } catch (error) {
    console.error("Admin brand update error:", error);
    return NextResponse.json({ error: "Failed to update brand" }, { status: 500 });
  }
}
