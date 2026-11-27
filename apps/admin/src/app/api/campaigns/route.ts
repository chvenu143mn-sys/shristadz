import { NextRequest, NextResponse } from "next/server";
import { adminError } from "@/lib/api-error";
import { logAdminAction } from "@/lib/audit";
import { createAdminClient } from "@/lib/supabase/admin";
import { createClient } from "@/lib/supabase/server";
import { requireAdminWithRateLimit } from "@/lib/session";

function admin(): ReturnType<typeof createAdminClient> {
  return createAdminClient();
}

// The RPC's own authorization errors. Any other failure is unexpected and must
// not have its message echoed back to the caller.
function campaignAuthStatus(error: { message?: string } | null): number | null {
  if (error?.message === "Not authenticated") return 401;
  if (error?.message === "Admin role required") return 403;
  return null;
}

export async function GET(request: NextRequest) {
  try {
    const auth = await requireAdminWithRateLimit(request);
    if ("error" in auth) return auth.error;
    const { data, error } = await admin().rpc("list_notification_campaigns");
    if (error) throw error;
    return NextResponse.json({ campaigns: data ?? [] });
  } catch (error) {
    console.error("Admin campaigns GET error:", error);
    return adminError(request, "Failed to fetch campaigns", 500);
  }
}

export async function POST(request: NextRequest) {
  try {
    const auth = await requireAdminWithRateLimit(request);
    if ("error" in auth) return auth.error;
    const body = await request.json().catch(() => ({}));
    const { title, body: bodyText, destination, audience = "all", userIds = [], batchSize = 500, throttleMs = 0, scheduleAt = null, timezone = "UTC", expiresAt = null } = body;

    if (typeof title !== "string" || !title.trim() || title.trim().length > 120) {
      return adminError(request, "title required (<=120)", 400);
    }
    if (typeof bodyText !== "string" || !bodyText.trim() || bodyText.trim().length > 500) {
      return adminError(request, "body required (<=500)", 400);
    }
    if (destination && (typeof destination !== "string" || !destination.startsWith("/"))) {
      return adminError(request, "destination must be a relative path", 400);
    }
    const validAudience = ["all", "specific", "test"];
    if (!validAudience.includes(audience)) {
      return adminError(request, "invalid audience", 400);
    }
    const ids = Array.isArray(userIds) ? userIds.filter((x): x is string => typeof x === "string") : [];

    const supabase = await createClient();
    const { data, error } = await supabase.rpc("create_notification_campaign", {
      p_title: title.trim(),
      p_body: bodyText.trim(),
      p_destination: destination || null,
      p_audience: audience,
      p_user_ids: ids,
      p_batch_size: Number.isInteger(batchSize) ? Math.min(Math.max(batchSize, 1), 1000) : 500,
      p_throttle_ms: Number.isInteger(throttleMs) ? Math.min(Math.max(throttleMs, 0), 600000) : 0,
      p_schedule_at: scheduleAt || null,
      p_timezone: timezone || "UTC",
      p_expires_at: expiresAt || null,
    });
    if (error) {
      const denied = campaignAuthStatus(error);
      if (denied) return adminError(request, error.message, denied);
      throw error;
    }

    try {
      await logAdminAction({
        action: "campaign.create",
        resourceType: "notification_campaigns",
        after: { id: data, title: title.trim(), audience },
        request,
        adminId: auth.user.id,
      });
    } catch (auditError) {
      // The campaign is already created. A failed audit write must be loud but
      // must not turn a success into a 500 that invites a duplicate retry.
      console.error("Admin campaigns POST audit error:", auditError);
    }

    return NextResponse.json({ ok: true, id: data });
  } catch (error) {
    console.error("Admin campaigns POST error:", error);
    return adminError(request, "Failed to create campaign", 500);
  }
}
