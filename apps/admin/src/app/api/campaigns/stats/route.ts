import { NextRequest, NextResponse } from "next/server";
import { adminError } from "@/lib/api-error";
import { createAdminClient } from "@/lib/supabase/admin";
import { requireAdminWithRateLimit } from "@/lib/session";

export async function GET(request: NextRequest) {
  try {
    const auth = await requireAdminWithRateLimit(request);
    if ("error" in auth) return auth.error;
    const admin = createAdminClient();
    const { data, error } = await admin.rpc("get_campaign_stats");
    if (error) throw error;
    return NextResponse.json({ stats: data ?? [] });
  } catch (error) {
    console.error("Admin campaign stats error:", error);
    return adminError(request, "Failed to fetch campaign stats", 500);
  }
}
