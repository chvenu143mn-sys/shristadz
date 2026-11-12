import { NextRequest, NextResponse } from "next/server";
import { adminError } from "@/lib/api-error";
import { createAdminClient } from "@/lib/supabase/admin";
import { requireAdminWithRateLimit } from "@/lib/session";

export async function GET(request: NextRequest) {
  try {
    const auth = await requireAdminWithRateLimit(request);
    if ("error" in auth) return auth.error;
    const admin = createAdminClient();

    const { data: admins, error } = await admin
      .from("User")
      .select("id, name, username, email, admin_role, isAdmin, role, totpEnabled, lastLoginAt")
      .or("isAdmin.eq.true,role.eq.ADMIN")
      .order("lastLoginAt", { ascending: false })
      .limit(500);
    if (error) throw error;

    return NextResponse.json({
      admins: (admins ?? []).map((u: any) => ({
        id: u.id,
        name: u.name,
        username: u.username,
        email: u.email,
        adminRole: u.admin_role ?? (u.isAdmin ? "ADMIN" : null),
        totpEnabled: Boolean(u.totpEnabled),
        lastLoginAt: u.lastLoginAt,
      })),
    });
  } catch (error) {
    console.error("Admin access API error:", error);
    return adminError(request, "Failed to fetch admins", 500);
  }
}
