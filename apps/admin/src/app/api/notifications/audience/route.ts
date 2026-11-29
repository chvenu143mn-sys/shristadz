import { NextResponse } from "next/server";
import { adminError } from "@/lib/api-error";
import { createAdminClient } from "@/lib/supabase/admin";
import { requireAdminWithRateLimit } from "@/lib/session";

/**
 * Recipient preview for the broadcast composer. A single send can reach the
 * whole user table, so the operator is shown the real number before the send
 * button unlocks instead of discovering it in the audit log afterwards.
 */
export async function GET(request: Request) {
  try {
    const auth = await requireAdminWithRateLimit(request);
    if ("error" in auth) return auth.error;
    const admin = createAdminClient();

    const { count, error } = await admin
      .from("User")
      .select("id", { count: "exact", head: true })
      .not("accountStatus", "in", "(SUSPENDED,DELETED,DELETION_PENDING)");
    if (error) throw error;

    return NextResponse.json({ audience: "all", recipients: count ?? 0 });
  } catch (error) {
    console.error("Admin notification audience API error:", error);
    return adminError(request, "Failed to count recipients", 500);
  }
}
