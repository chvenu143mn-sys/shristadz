import { NextRequest, NextResponse } from "next/server";
import { createAdminClient } from "@/lib/supabase/admin";
import { requireAdminOrResponse } from "@/lib/session";

export async function GET(
  request: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  try {
    const auth = await requireAdminOrResponse(request);
    if ("error" in auth) return auth.error;
    const admin = createAdminClient();
    const { id } = await params;

    // Fetch audit history from admin_actions log
    const { data: auditLogs, error } = await admin
      .from("admin_actions")
      .select(`
        id,
        action,
        before,
        after,
        created_at,
        admin:User!admin_actions_admin_id_fkey(name, username)
      `)
      .eq("resource_type", "Report")
      .eq("resource_id", id)
      .order("created_at", { ascending: false });

    if (error) throw error;

    const history = (auditLogs ?? []).map((log: any) => {
      const admin = Array.isArray(log.admin) ? log.admin[0] : log.admin;
      return {
        id: log.id,
        action: log.action,
        before: log.before || {},
        after: log.after || {},
        createdAt: log.created_at,
        adminName: admin?.name || admin?.username || "Unknown Admin",
      };
    });

    return NextResponse.json({ history });
  } catch (error) {
    console.error("Audit history API error:", error);
    return NextResponse.json({ error: "Failed to fetch audit history" }, { status: 500 });
  }
}