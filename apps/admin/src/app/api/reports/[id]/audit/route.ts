import { NextRequest, NextResponse } from "next/server";
import { adminError } from "@/lib/api-error";
import { createAdminClient } from "@/lib/supabase/admin";
import { requireAdminWithRateLimit } from "@/lib/session";

const LIMIT = 100;

export async function GET(
  request: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  try {
    const auth = await requireAdminWithRateLimit(request);
    if ("error" in auth) return auth.error;
    const admin = createAdminClient();
    const { id } = await params;

    const { data: entries, error } = await admin
      .from("admin_audit_log")
      .select("id, action, before, after, created_at, admin_id")
      .eq("resource_type", "Report")
      .eq("resource_id", id)
      .order("created_at", { ascending: false })
      .limit(LIMIT);
    if (error) throw error;

    const adminIds = [...new Set((entries ?? []).map((e) => e.admin_id).filter((id): id is string => Boolean(id)))];
    const admins: Record<string, { name: string | null; username: string; email: string | null }> = {};
    if (adminIds.length > 0) {
      const { data: profiles } = await admin
        .from("User")
        .select("id, name, username, email")
        .in("id", adminIds);
      for (const p of profiles ?? []) {
        admins[p.id] = { name: p.name, username: p.username, email: p.email };
      }
    }

    const history = (entries ?? []).map((e) => {
      const profile = e.admin_id ? admins[e.admin_id] : null;
      return {
        id: e.id,
        action: e.action,
        before: e.before ?? {},
        after: e.after ?? {},
        createdAt: e.created_at,
        adminName: profile
          ? profile.name || profile.email || `@${profile.username}`
          : "System",
      };
    });

    return NextResponse.json({ history });
  } catch (error) {
    console.error("Admin report audit API error:", error);
    return adminError(request, "Failed to fetch audit history", 500);
  }
}
