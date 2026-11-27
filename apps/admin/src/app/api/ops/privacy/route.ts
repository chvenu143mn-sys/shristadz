import { NextRequest, NextResponse } from "next/server";
import { adminError } from "@/lib/api-error";
import { createAdminClient } from "@/lib/supabase/admin";
import { requireAdminWithRateLimit } from "@/lib/session";

export async function GET(request: NextRequest) {
  try {
    const auth = await requireAdminWithRateLimit(request);
    if ("error" in auth) return auth.error;
    const admin = createAdminClient();

    const [deletionsResult, consentsResult] = await Promise.all([
      admin
        .from("User")
        .select("id, name, username, email, accountStatus, purgeAt, deletedAt", { count: "exact" })
        .eq("accountStatus", "DELETION_PENDING")
        .order("purgeAt", { ascending: true })
        .limit(100),
      admin
        .from("user_consents")
        .select("id, user_id, purpose, status, granted_at, withdrawn_at, denied_at, updated_at", { count: "exact" })
        .order("updated_at", { ascending: false })
        .limit(20),
    ]);

    // A failed read must never be indistinguishable from an empty queue. The
    // page renders any non-OK response as an error banner with a retry.
    if (deletionsResult.error || consentsResult.error) {
      console.error(
        "Admin privacy API query error:",
        deletionsResult.error ?? consentsResult.error
      );
      return adminError(request, "Failed to fetch privacy requests", 500);
    }

    return NextResponse.json({
      deletions: {
        total: deletionsResult.count ?? 0,
        pending: (deletionsResult.data ?? []).map((u: any) => ({
          id: u.id,
          name: u.name,
          username: u.username,
          email: u.email,
          purgeAt: u.purgeAt,
          deletedAt: u.deletedAt,
        })),
      },
      consents: {
        total: consentsResult.count ?? 0,
        recent: (consentsResult.data ?? []).map((c: any) => ({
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
