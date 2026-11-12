import { NextRequest, NextResponse } from "next/server";
import { adminError } from "@/lib/api-error";
import { createAdminClient } from "@/lib/supabase/admin";
import { requireAdminWithRateLimit } from "@/lib/session";

export async function GET(request: NextRequest) {
  try {
    const auth = await requireAdminWithRateLimit(request);
    if ("error" in auth) return auth.error;
    const admin = createAdminClient();

    const [{ data: pendingDeletions, count: deletionTotal }, { data: recentConsents, count: consentTotal }] =
      await Promise.all([
        admin
          .from("User")
          .select("id, name, username, email, accountStatus, purgeAt, deletedAt")
          .eq("accountStatus", "DELETION_PENDING")
          .order("purgeAt", { ascending: true })
          .limit(100),
        admin
          .from("user_consents")
          .select("id, user_id, purpose, status, granted_at, withdrawn_at, denied_at, updated_at")
          .order("updated_at", { ascending: false })
          .limit(20),
      ]);

    return NextResponse.json({
      deletions: {
        total: deletionTotal ?? 0,
        pending: (pendingDeletions ?? []).map((u: any) => ({
          id: u.id,
          name: u.name,
          username: u.username,
          email: u.email,
          purgeAt: u.purgeAt,
          deletedAt: u.deletedAt,
        })),
      },
      consents: {
        total: consentTotal ?? 0,
        recent: (recentConsents ?? []).map((c: any) => ({
          id: c.id,
          userId: c.user_id,
          purpose: c.purpose,
          status: c.status,
          grantedAt: c.granted_at,
          withdrawnAt: c.withdrawn_at,
          deniedAt: c.denied_at,
          updatedAt: c.updated_at,
        })),
      },
    });
  } catch (error) {
    console.error("Admin privacy API error:", error);
    return adminError(request, "Failed to fetch privacy requests", 500);
  }
}
