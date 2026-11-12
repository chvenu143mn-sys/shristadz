import { NextRequest, NextResponse } from "next/server";
import { adminError } from "@/lib/api-error";
import { createAdminClient } from "@/lib/supabase/admin";
import { requireAdminWithRateLimit } from "@/lib/session";

export async function GET(request: NextRequest) {
  try {
    const auth = await requireAdminWithRateLimit(request);
    if ("error" in auth) return auth.error;
    const admin = createAdminClient();

    const since24h = new Date(Date.now() - 24 * 60 * 60 * 1000).toISOString();

    const [
      { count: webhookTotal },
      { count: webhookUnresolved },
      { data: recentWebhooks },
      { count: uploadTotal },
      { count: uploadFailed },
      { count: uploadProcessing },
      { data: recentFailedUploads },
      { count: pushQueueTotal },
      { count: securityBlocks },
    ] = await Promise.all([
      admin.from("webhook_events").select("id", { count: "exact", head: true }),
      admin.from("webhook_events").select("id", { count: "exact", head: true }).eq("resolved", false),
      admin
        .from("webhook_events")
        .select("id, source, error_message, created_at")
        .eq("resolved", false)
        .order("created_at", { ascending: false })
        .limit(5),
      admin.from("VideoUpload").select("id", { count: "exact", head: true }),
      admin.from("VideoUpload").select("id", { count: "exact", head: true }).eq("status", "failed"),
      admin.from("VideoUpload").select("id", { count: "exact", head: true }).eq("status", "processing"),
      admin
        .from("VideoUpload")
        .select("guid, userId, status, createdAt")
        .eq("status", "failed")
        .order("createdAt", { ascending: false })
        .limit(5),
      admin.from("push_delivery_queue").select("id", { count: "exact", head: true }),
      admin
        .from("security_events")
        .select("id", { count: "exact", head: true })
        .eq("event_type", "rate_limit_blocked")
        .gte("created_at", since24h),
    ]);

    return NextResponse.json({
      webhooks: {
        total: webhookTotal ?? 0,
        unresolved: webhookUnresolved ?? 0,
        recent: (recentWebhooks ?? []).map((e: any) => ({
          id: e.id,
          source: e.source,
          errorMessage: e.error_message ?? null,
          createdAt: e.created_at,
        })),
      },
      uploads: {
        total: uploadTotal ?? 0,
        failed: uploadFailed ?? 0,
        processing: uploadProcessing ?? 0,
        recentFailed: (recentFailedUploads ?? []).map((u: any) => ({
          guid: u.guid,
          userId: u.userId,
          status: u.status,
          createdAt: u.createdAt,
        })),
      },
      pushQueue: { total: pushQueueTotal ?? 0 },
      security: { blocks24h: securityBlocks ?? 0 },
      redis: { configured: Boolean(process.env.UPSTASH_REDIS_REST_URL) },
    });
  } catch (error) {
    console.error("Admin ops monitor API error:", error);
    return adminError(request, "Failed to fetch integration status", 500);
  }
}
