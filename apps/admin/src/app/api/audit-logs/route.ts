import { NextRequest, NextResponse } from "next/server";
import { adminError } from "@/lib/api-error";
import { createAdminClient } from "@/lib/supabase/admin";
import { requireAdminWithRateLimit } from "@/lib/session";

const LIMIT = 500;

export async function GET(request: NextRequest) {
  try {
    const auth = await requireAdminWithRateLimit(request);
    if ("error" in auth) return auth.error;

    const admin = createAdminClient();
    const { data: entries, error } = await admin
      .from("admin_audit_log")
      .select("id, created_at, admin_id, action, resource_type, resource_id, after, ip")
      .order("created_at", { ascending: false })
      .limit(LIMIT);
    if (error) throw error;

    const missingBefore = (entries ?? []).filter((e) => e.after == null).map((e) => e.id);
    const beforeById: Record<string, unknown> = {};
    for (let i = 0; i < missingBefore.length; i += 100) {
      const { data: beforeRows, error: beforeError } = await admin
        .from("admin_audit_log")
        .select("id, before")
        .in("id", missingBefore.slice(i, i + 100));
      if (beforeError) throw beforeError;
      for (const b of beforeRows ?? []) beforeById[b.id] = b.before;
    }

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

    const rows = (entries ?? []).map((e) => {
      const profile = e.admin_id ? admins[e.admin_id] : null;
      return {
        id: e.id,
        time: e.created_at,
        admin: profile
          ? profile.name || profile.email || `@${profile.username}`
          : null,
        action: e.action,
        target: e.resource_type ? `${e.resource_type}${e.resource_id ? ` · ${String(e.resource_id).slice(0, 8)}` : ""}` : " - ",
        details: e.after ?? beforeById[e.id] ?? null,
        ip: e.ip ?? null,
      };
    });

    return NextResponse.json({ entries: rows, total: rows.length, limit: LIMIT });
  } catch (error) {
    console.error("Admin audit logs API error:", error);
    return adminError(request, "Failed to fetch audit logs", 500);
  }
}
