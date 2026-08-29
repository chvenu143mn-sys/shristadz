import { NextRequest, NextResponse } from "next/server";
import { createClient } from "@/lib/supabase/server";
import { requireAuth } from "@/lib/session";
import { ipKey, rateLimit, rateLimitedResponse } from "@/lib/rate-limit";
import { isConsentPurpose, withdrawConsent } from "@/lib/legal";
import { applyHeaders, noStoreHeaders } from "@/lib/http";

export async function GET() {
  try {
    const user = await requireAuth();
    const supabase = await createClient();

    const { data, error } = await supabase
      .from("user_consents")
      .select("purpose, status, granted_at, withdrawn_at")
      .eq("user_id", user.id)
      .order("purpose");

    if (error) throw error;

    return applyHeaders(NextResponse.json({ data: data ?? [] }), noStoreHeaders());
  } catch (error) {
    if (error instanceof Error && error.message === "Unauthorized") {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }
    console.error("Legal consent list error:", error);
    return NextResponse.json({ error: "Failed to load consent preferences" }, { status: 500 });
  }
}

export async function POST(request: NextRequest) {
  try {
    const ip = ipKey(request);
    const rl = await rateLimit({ key: `legal-consent:${ip}`, limit: 20, windowMs: 60_000 });
    if (!rl.ok) return rateLimitedResponse(rl.retryAfterMs ?? 60_000);

    const user = await requireAuth();
    const supabase = await createClient();

    const body = await request.json().catch(() => null);
    const purpose = body?.purpose;

    if (typeof purpose !== "string" || !isConsentPurpose(purpose)) {
      return NextResponse.json({ error: "Valid purpose required" }, { status: 400 });
    }

    const result = await withdrawConsent(supabase, purpose);
    return NextResponse.json(result);
  } catch (error) {
    if (error instanceof Error && error.message === "Unauthorized") {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }
    console.error("Legal consent withdraw error:", error);
    return NextResponse.json({ error: "Failed to withdraw consent" }, { status: 500 });
  }
}
