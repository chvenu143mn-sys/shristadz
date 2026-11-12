import { NextRequest, NextResponse } from "next/server";
import { adminError } from "@/lib/api-error";
import { logAdminAction } from "@/lib/audit";
import { createAdminClient } from "@/lib/supabase/admin";
import {  requireAdminWithRateLimit, type CurrentUser  } from "@/lib/session";

export async function GET(request: Request) {
  try {
    const auth = await requireAdminWithRateLimit(request);
    if ("error" in auth) return auth.error;
    const user = auth.user;
    const safeUser: CurrentUser = {
      id: user.id,
      email: user.email,
      name: user.name,
      username: user.username,
      image: user.image,
      isVerified: user.isVerified,
    };
    return NextResponse.json({ user: safeUser });
  } catch (error) {
    console.error("Admin me API error:", error);
    return adminError(request, "Failed to fetch profile", 500);
  }
}

export async function PATCH(request: NextRequest) {
  try {
    const auth = await requireAdminWithRateLimit(request);
    if ("error" in auth) return auth.error;
    const user = auth.user;
    const body = await request.json();
    const rawName = typeof body?.name === "string" ? body.name : "";
    const clean = rawName.normalize("NFKC").replace(/\s+/g, " ").trim();
    if (clean.length < 2 || clean.length > 50 || /[\x00-\x1f\x7f]/.test(clean)) {
      return adminError(request, "Name must be 2-50 characters", 400);
    }

    const admin = createAdminClient();
    const { error } = await admin.from("User").update({ name: clean }).eq("id", user.id);
    if (error) throw error;
    await logAdminAction({
      action: "admin.profile.name_updated",
      resourceType: "User",
      resourceId: user.id,
      before: { name: user.name },
      after: { name: clean },
      request,
    });
    return NextResponse.json({ ok: true, name: clean });
  } catch (error) {
    console.error("Admin me update error:", error);
    return adminError(request, "Failed to update profile", 500);
  }
}
