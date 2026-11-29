import { NextRequest, NextResponse } from "next/server";
import { adminError } from "@/lib/api-error";
import { logAdminAction } from "@/lib/audit";
import { createAdminClient } from "@/lib/supabase/admin";
import { requireAdminWithRateLimit } from "@/lib/session";
import { clampInt, clampLimit, escapeIlike } from "@/lib/validate";

export async function GET(request: NextRequest) {
  try {
    const auth = await requireAdminWithRateLimit(request);
    if ("error" in auth) return auth.error;
    const admin = createAdminClient();
    const { searchParams } = new URL(request.url);
    const q = searchParams.get("q")?.trim();
    const page = clampInt(searchParams.get("page"), 1);
    const limit = clampLimit(searchParams.get("limit"), 100, 50);
    const from = (page - 1) * limit;

    let query = admin
      .from("User")
      .select(
        `
        id, name, username, role, isVerified, followerCount, videoCount, createdAt,
        creatorProfile:CreatorProfile(displayName, tagline)
      `,
        { count: "exact" }
      )
      .in("role", ["CREATOR", "BRAND"])
      .order("followerCount", { ascending: false })
      .range(from, from + limit - 1);

    if (q) {
      const term = escapeIlike(q);
      const ors = [`username.ilike.%${term}%`, `name.ilike.%${term}%`];
      // Display names live on the joined profile, so resolve those ids first
      // (bounded) and fold them into the same OR tree instead of loading the
      // whole creator table to filter it in memory.
      const { data: nameMatches } = await admin
        .from("CreatorProfile")
        .select("userId")
        .ilike("displayName", `%${term}%`)
        .limit(200);
      const nameIds = (nameMatches ?? []).map((r: any) => r.userId).filter(Boolean);
      if (nameIds.length > 0) ors.push(`id.in.(${nameIds.join(",")})`);
      query = query.or(ors.join(","));
    }

    const { data: users, error, count } = await query;
    if (error) throw error;

    // Converted brands: role=BRAND with an APPROVED creator application
    // (SP1 creator capability). They are creators for UI purposes.
    const ids = (users ?? []).map((u: any) => u.id);
    let approvedMap = new Map<string, boolean>();
    if (ids.length > 0) {
      const { data: apps, error: appsErr } = await admin
        .from("CreatorApplication")
        .select("userId")
        .eq("status", "APPROVED")
        .in("userId", ids);
      if (appsErr) throw appsErr;
      approvedMap = new Map((apps ?? []).map((a: any) => [a.userId, true]));
    }

    const rows = (users ?? []).map((u: any) => {
      const profile = Array.isArray(u.creatorProfile) ? u.creatorProfile?.[0] : u.creatorProfile;
      const converted = u.role === "BRAND" && approvedMap.has(u.id);
      return {
        id: u.id,
        name: profile?.displayName || u.name || u.username,
        handle: `@${u.username}`,
        followers: u.followerCount ?? 0,
        videos: u.videoCount ?? 0,
        status: "active",
        verified: u.isVerified,
        converted,
        joined: u.createdAt ? new Date(u.createdAt).toLocaleDateString("en-IN", { day: "numeric", month: "short", year: "numeric" }) : "",
      };
    });

    return NextResponse.json({ creators: rows, total: count ?? rows.length, page, limit });
  } catch (error) {
    console.error("Admin creators API error:", error);
    return adminError(request, "Failed to fetch creators", 500);
  }
}

export async function PATCH(request: NextRequest) {
  try {
    const auth = await requireAdminWithRateLimit(request);
    if ("error" in auth) return auth.error;
    const admin = createAdminClient();
    const { id, isVerified } = await request.json();
    if (!id) return adminError(request, "id is required", 400);
    if (typeof isVerified !== "boolean") {
      return adminError(request, "isVerified must be a boolean", 400);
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
    return adminError(request, "Failed to update creator", 500);
  }
}
