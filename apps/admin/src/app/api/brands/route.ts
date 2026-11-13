import { NextRequest, NextResponse } from "next/server";
import { adminError } from "@/lib/api-error";
import { logAdminAction } from "@/lib/audit";
import { createAdminClient } from "@/lib/supabase/admin";
import { requireAdminWithRateLimit } from "@/lib/session";
import { notifyUser } from "@/lib/notify";
import { clampInt, clampLimit } from "@/lib/validate";
import { mayActOn, PEER_ADMIN_DENIED } from "@/lib/super-admin";

export async function GET(request: NextRequest) {
  try {
    const auth = await requireAdminWithRateLimit(request);
    if ("error" in auth) return auth.error;
    const admin = createAdminClient();
    const { searchParams } = new URL(request.url);
    const q = searchParams.get("q")?.toLowerCase();
    const page = clampInt(searchParams.get("page"), 1);
    const limit = clampLimit(searchParams.get("limit"), 100, 50);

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
          website: profile?.website ?? " - ",
          products: u.videoCount ?? 0,
          status: u.role === "SUSPENDED" ? "suspended" : "active",
          joined: u.createdAt ? new Date(u.createdAt).toLocaleDateString("en-IN", { day: "numeric", month: "short", year: "numeric" }) : "",
        };
      })
      .filter((b) => !q || b.name.toLowerCase().includes(q) || b.handle.toLowerCase().includes(q));

    const total = rows.length;
    const start = (page - 1) * limit;
    const paged = rows.slice(start, start + limit);

    return NextResponse.json({ brands: paged, total, page, limit });
  } catch (error) {
    console.error("Admin brands API error:", error);
    return adminError(request, "Failed to fetch brands", 500);
  }
}

export async function PATCH(request: NextRequest) {
  try {
    const auth = await requireAdminWithRateLimit(request);
    if ("error" in auth) return auth.error;
    const admin = createAdminClient();
    const { id, status } = await request.json();
    if (!id || !status) return adminError(request, "id and status are required", 400);
    if (status !== "suspended" && status !== "active") {
      return adminError(request, "Invalid status", 400);
    }
    if (!(await mayActOn(admin, auth.user.id, id))) {
      return adminError(request, PEER_ADMIN_DENIED, 403);
    }
    const targetRole = status === "suspended" ? "SUSPENDED" : "BRAND";
    const { data: before } = await admin
      .from("User")
      .select("role, previous_role")
      .eq("id", id)
      .maybeSingle();
    // Role-preserving suspend/reinstate (mirrors /api/users): suspending
    // stashes the pre-suspension role in previous_role; reinstating restores
    // it instead of hard-coding BRAND (202611081000_users_previous_role).
    const patch: Record<string, unknown> = { role: targetRole };
    if (before?.role) {
      if (targetRole === "SUSPENDED") {
        if (before.role !== "SUSPENDED") {
          patch.previous_role = before.role;
        }
      } else if (before.role === "SUSPENDED") {
        patch.role = before.previous_role ?? "BRAND";
        patch.previous_role = null;
      }
    }
    const { data: updated, error } = await admin
      .from("User")
      .update(patch as any)
      .eq("id", id)
      .select("id");
    if (error) throw error;
    if (!updated || updated.length === 0) {
      return adminError(request, "Brand not found", 404);
    }
    await logAdminAction({
      action: "brand.status.update",
      resourceType: "User",
      resourceId: id,
      before: {
        role: before?.role,
        ...(before?.previous_role != null ? { previous_role: before.previous_role } : {}),
      },
      after: {
        role: patch.role,
        ...(patch.previous_role !== undefined ? { previous_role: patch.previous_role } : {}),
      },
      request,
    });
    if (before?.role !== patch.role) {
      if (patch.role === "SUSPENDED") {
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
    return adminError(request, "Failed to update brand", 500);
  }
}
