import { NextRequest, NextResponse } from "next/server";
import { createAdminClient } from "@/lib/supabase/admin";
import { requireAdminOrResponse } from "@/lib/session";

const EXPIRED_DAYS = 30;

function isExpiredRow(row: { last_seen_at: string | null; created_at: string | null; revoked_at: string | null }, threshold: Date): boolean {
  if (row.revoked_at) return false;
  const last = row.last_seen_at ? new Date(row.last_seen_at) : row.created_at ? new Date(row.created_at) : null;
  if (!last) return true;
  return last.getTime() < threshold.getTime();
}

export async function GET(request: NextRequest) {
  try {
    const auth = await requireAdminOrResponse(request);
    if ("error" in auth) return auth.error;
    const admin = createAdminClient();
    const { searchParams } = new URL(request.url);
    const q = (searchParams.get("q") ?? searchParams.get("search") ?? "").trim();
    const statusFilter = (searchParams.get("status") ?? "all").toLowerCase();
    const pageParam = parseInt(searchParams.get("page") ?? "1", 10);
    const limitParam = parseInt(searchParams.get("limit") ?? "50", 10);
    const page = Number.isFinite(pageParam) && pageParam > 0 ? pageParam : 1;
    const limit = Number.isFinite(limitParam) ? Math.min(Math.max(limitParam, 1), 100) : 50;
    const offset = (page - 1) * limit;

    const threshold = new Date(Date.now() - EXPIRED_DAYS * 24 * 60 * 60 * 1000);
    const thresholdIso = threshold.toISOString();

    const [{ count: totalCount, error: totalErr }, { count: revokedCount, error: revokedErr }] = await Promise.all([
      admin.from("push_subscriptions").select("id", { count: "exact", head: true }),
      admin.from("push_subscriptions").select("id", { count: "exact", head: true }).not("revoked_at", "is", null),
    ]);

    if (totalErr) {
      const msg = String((totalErr as any).message ?? "");
      const code = (totalErr as any).code;
      if (code === "42P01" || msg.includes("does not exist")) {
        return NextResponse.json({
          subscriptions: [],
          total: 0,
          page,
          limit,
          totalPages: 0,
          health: { total: 0, active: 0, revoked: 0, expired: 0, healthy: 0 },
        });
      }
      throw totalErr;
    }
    if (revokedErr) throw revokedErr;

    const total = totalCount ?? 0;
    const revoked = revokedCount ?? 0;

    let expired = 0;
    let healthy = 0;
    try {
      const { data: sample, error: sampleErr } = await admin
        .from("push_subscriptions")
        .select("last_seen_at, created_at, revoked_at")
        .is("revoked_at", null)
        .limit(5000);
      if (!sampleErr && sample) {
        expired = (sample as any[]).filter((r) => isExpiredRow(r, threshold)).length;
        const activeSample = (sample as any[]).length;
        if (activeSample === 5000 && total - revoked > 5000) {
          const ratio = expired / activeSample;
          expired = Math.round(ratio * (total - revoked));
        }
      } else {
        const { count: expiredWithSeen } = await admin
          .from("push_subscriptions")
          .select("id", { count: "exact", head: true })
          .is("revoked_at", null)
          .lt("last_seen_at", thresholdIso);
        const { count: expiredNeverSeen } = await admin
          .from("push_subscriptions")
          .select("id", { count: "exact", head: true })
          .is("revoked_at", null)
          .is("last_seen_at", null)
          .lt("created_at", thresholdIso);
        expired = (expiredWithSeen ?? 0) + (expiredNeverSeen ?? 0);
      }
    } catch {
      expired = 0;
    }

    const active = Math.max(0, total - revoked);
    healthy = Math.max(0, active - expired);

    let query = admin
      .from("push_subscriptions")
      .select("id, user_id, endpoint, user_agent, device_name, created_at, updated_at, last_seen_at, revoked_at", {
        count: "exact",
      })
      .order("updated_at", { ascending: false });

    if (statusFilter === "revoked") {
      query = query.not("revoked_at", "is", null);
    } else if (statusFilter === "active") {
      query = query.is("revoked_at", null);
    }

    if (q) {
      const escaped = q.replace(/[%_\\]/g, "\\$&").replace(/,/g, "");
      query = query.or(`endpoint.ilike.%${escaped}%,user_id.ilike.%${escaped}%,device_name.ilike.%${escaped}%`);
    }

    if (statusFilter !== "expired") {
      query = query.range(offset, offset + limit - 1);
    } else {
      query = query.limit(500);
    }

    const { data, count, error } = await query;
    if (error) throw error;

    const userIds = [...new Set((data ?? []).map((r: any) => r.user_id).filter(Boolean))];
    let userMap: Record<string, { id: string; name: string | null; username: string; email: string | null; image: string | null }> = {};
    if (userIds.length > 0) {
      const { data: users } = await admin.from("User").select("id, name, username, email, image").in("id", userIds.slice(0, 100));
      for (const u of (users as any[]) ?? []) userMap[u.id] = u;
    }

    let prefsMap: Record<string, { pushEnabled: boolean | null }> = {};
    if (userIds.length > 0) {
      const { data: prefs, error: prefsErr } = await admin
        .from("user_notification_preferences")
        .select("user_id, legal_updates_push, likes, comments, followers")
        .in("user_id", userIds.slice(0, 100));
      if (!prefsErr && prefs) {
        for (const p of prefs as any[]) {
          prefsMap[p.user_id] = { pushEnabled: p.legal_updates_push ?? null };
        }
      }
    }

    let rows = (data ?? []).map((r: any) => {
      const user = userMap[r.user_id] ?? null;
      let health: "revoked" | "expired" | "healthy" = "healthy";
      let healthLabel = "active";
      if (r.revoked_at) {
        health = "revoked";
        healthLabel = "revoked";
      } else if (isExpiredRow(r, threshold)) {
        health = "expired";
        healthLabel = "expired";
      } else {
        health = "healthy";
        healthLabel = "healthy";
      }
      const lastSeen = r.last_seen_at ?? r.updated_at ?? r.created_at;
      return {
        id: String(r.id),
        userId: r.user_id,
        user_id: r.user_id,
        user,
        userLabel: user ? user.name ?? user.username ?? user.email ?? "Unknown" : r.user_id?.slice(0, 8) ?? "—",
        handle: user ? `@${user.username}` : "—",
        endpoint: r.endpoint,
        endpointShort: r.endpoint ? `${r.endpoint.slice(0, 42)}…` : "—",
        userAgent: r.user_agent ?? null,
        deviceName: r.device_name ?? null,
        createdAt: r.created_at,
        updatedAt: r.updated_at,
        lastSeenAt: r.last_seen_at,
        revokedAt: r.revoked_at,
        lastSeen: lastSeen ? new Date(lastSeen).toLocaleDateString("en-IN", { day: "numeric", month: "short", hour: "2-digit", minute: "2-digit" }) : "—",
        createdAtLabel: r.created_at
          ? new Date(r.created_at).toLocaleDateString("en-IN", { day: "numeric", month: "short" })
          : "",
        health,
        status: healthLabel,
        isRevoked: !!r.revoked_at,
        isExpired: health === "expired",
        pushPreference: prefsMap[r.user_id]?.pushEnabled ?? null,
      };
    });

    if (statusFilter === "expired") {
      rows = rows.filter((r) => r.health === "expired");
      const filteredTotal = rows.length;
      const paged = rows.slice(offset, offset + limit);
      return NextResponse.json({
        subscriptions: paged,
        total: filteredTotal,
        page,
        limit,
        totalPages: Math.ceil(filteredTotal / limit),
        health: { total, active, revoked, expired, healthy },
        thresholdDays: EXPIRED_DAYS,
      });
    }

    const totalForResponse = count ?? rows.length;

    return NextResponse.json({
      subscriptions: rows,
      total: totalForResponse,
      page,
      limit,
      totalPages: Math.ceil(totalForResponse / limit),
      health: { total, active, revoked, expired, healthy },
      thresholdDays: EXPIRED_DAYS,
    });
  } catch (error) {
    console.error("Admin push-health API error:", error);
    return NextResponse.json({ error: "Failed to fetch push health" }, { status: 500 });
  }
}
