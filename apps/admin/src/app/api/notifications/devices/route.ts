import { NextRequest, NextResponse } from "next/server";
import { adminError } from "@/lib/api-error";
import { createAdminClient } from "@/lib/supabase/admin";
import { requireAdminWithRateLimit } from "@/lib/session";
import { clampInt, clampLimit } from "@/lib/validate";

/**
 * Native device registry (FCM) — admin console.
 *
 * Raw tokens are never returned; the registry exposes only the token hash
 * (truncated), platform, status, and metadata. Full tokens stay server-side.
 */
export async function GET(request: NextRequest) {
  try {
    const auth = await requireAdminWithRateLimit(request);
    if ("error" in auth) return auth.error;
    const admin = createAdminClient();

    const { searchParams } = new URL(request.url);
    const q = (searchParams.get("q") ?? "").trim();
    const platform = (searchParams.get("platform") ?? "all").toUpperCase();
    const status = (searchParams.get("status") ?? "all").toLowerCase();
    const page = clampInt(searchParams.get("page"), 1);
    const limit = clampLimit(searchParams.get("limit"), 100, 50);
    const offset = (page - 1) * limit;

    let query = admin
      .from("device_registrations")
      .select("id, user_id, platform, provider, token_hash, installation_id, app_version, os_version, device_name, locale, time_zone, permission_state, status, last_token_refresh_at, last_seen_at, last_provider_error, created_at, updated_at, revoked_at", {
        count: "exact",
      })
      .order("updated_at", { ascending: false })
      .range(offset, offset + limit - 1);

    if (platform === "ANDROID" || platform === "IOS") query = query.eq("platform", platform);
    if (status !== "all") query = query.eq("status", status);
    if (q) {
      const escaped = q.replace(/[%_\\]/g, "\\$&");
      query = query.or(
        `user_id.ilike.%${escaped}%,device_name.ilike.%${escaped}%,os_version.ilike.%${escaped}%,token_hash.ilike.%${escaped}%`
      );
    }

    const { data, count, error } = await query;
    if (error) throw error;

    const userIds = [...new Set((data ?? []).map((r) => r.user_id).filter(Boolean))] as string[];
    let userMap: Record<string, { name: string | null; username: string; email: string | null }> = {};
    if (userIds.length > 0) {
      const { data: users } = await admin
        .from("User")
        .select("id, name, username, email")
        .in("id", userIds.slice(0, 100));
      for (const u of (users ?? []) as { id: string; name: string | null; username: string; email: string | null }[]) {
        userMap[u.id] = u;
      }
    }

    const rows = (data ?? []).map((r) => {
      const user = userMap[r.user_id];
      return {
        id: r.id,
        userId: r.user_id,
        userLabel: user ? user.name ?? user.username ?? user.email ?? "Unknown" : r.user_id.slice(0, 8),
        handle: user ? `@${user.username}` : null,
        platform: r.platform,
        provider: r.provider,
        tokenHashShort: r.token_hash ? `${r.token_hash.slice(0, 12)}…` : null,
        installationId: r.installation_id,
        appVersion: r.app_version,
        osVersion: r.os_version,
        deviceName: r.device_name,
        locale: r.locale,
        timeZone: r.time_zone,
        permissionState: r.permission_state,
        status: r.status,
        lastTokenRefresh: r.last_token_refresh_at,
        lastSeen: r.last_seen_at,
        lastProviderError: r.last_provider_error,
        createdAt: r.created_at,
        revokedAt: r.revoked_at,
      };
    });

    return NextResponse.json({ devices: rows, total: count ?? 0, page, limit });
  } catch (error) {
    console.error("Admin devices API error:", error);
    return adminError(request, "Failed to fetch devices", 500);
  }
}
