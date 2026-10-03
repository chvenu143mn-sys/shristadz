import { NextRequest, NextResponse } from "next/server";
import { createClient } from "@/lib/supabase/server";
import { requireAuth } from "@/lib/session";
import { ipKey, rateLimit, rateLimitedResponse } from "@/lib/rate-limit";
import { grantConsent, isConsentPurpose, withdrawConsent } from "@/lib/legal";
import { applyHeaders, noStoreHeaders } from "@/lib/http";

export async function GET() {
  try {
    const user = await requireAuth();
    const supabase = await createClient();

    const { data, error } = await supabase.rpc("get_my_consents");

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
    const action = body?.action ?? "withdraw";

    if (typeof purpose !== "string" || !isConsentPurpose(purpose)) {
      return NextResponse.json({ error: "Valid purpose required" }, { status: 400 });
    }
    if (action !== "grant" && action !== "withdraw") {
      return NextResponse.json({ error: "Valid action required" }, { status: 400 });
    }

    const result =
      action === "grant" ? await grantConsent(supabase, purpose) : await withdrawConsent(supabase, purpose);
    return NextResponse.json(result);
  } catch (error) {
    if (error instanceof Error && error.message === "Unauthorized") {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }
    console.error("Legal consent update error:", error);
    return NextResponse.json({ error: "Failed to update consent" }, { status: 500 });
  }
}
