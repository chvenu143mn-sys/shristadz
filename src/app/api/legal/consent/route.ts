import { NextRequest, NextResponse } from "next/server";
import { createClient } from "@/lib/supabase/server";
import { requireAuth } from "@/lib/session";
import { ipKey, rateLimit, rateLimitedResponse } from "@/lib/rate-limit";
import { grantConsent, isConsentPurpose, withdrawConsent, denyConsent } from "@/lib/legal";
import { invalidateStatusCache } from "@/lib/legal-status-cache";
import { applyHeaders, noStoreHeaders } from "@/lib/http";

export async function GET() {
  try {
    const [, supabase] = await Promise.all([requireAuth(), createClient()]);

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
    const bodyPromise = request.json().catch(() => null);
    const rl = await rateLimit({ key: `legal-consent:${ip}`, limit: 20, windowMs: 60_000 });
    if (!rl.ok) return rateLimitedResponse(rl.retryAfterMs ?? 60_000);

    const [, supabase] = await Promise.all([requireAuth(), createClient()]);
    const body = await bodyPromise;
    const action = body?.action ?? "withdraw";

    const purposeValue: unknown = Array.isArray(body?.purposes) ? body.purposes : body?.purpose;
    let purposes: string[] = [];
    if (Array.isArray(purposeValue)) {
      const valid = purposeValue.every((p) => typeof p === "string" && isConsentPurpose(p));
      if (!valid || purposeValue.length === 0) {
        return NextResponse.json({ error: "Valid purpose required" }, { status: 400 });
      }
      purposes = Array.from(new Set(purposeValue));
    } else if (typeof purposeValue === "string" && isConsentPurpose(purposeValue)) {
      purposes = [purposeValue];
    } else {
      return NextResponse.json({ error: "Valid purpose required" }, { status: 400 });
    }

    if (action !== "grant" && action !== "withdraw" && action !== "deny") {
      return NextResponse.json({ error: "Valid action required" }, { status: 400 });
    }

    const results = await Promise.all(
      purposes.map((purpose) => {
        if (action === "grant") return grantConsent(supabase, purpose);
        if (action === "deny") return denyConsent(supabase, purpose);
        return withdrawConsent(supabase, purpose);
      })
    );
    // Consent changes affect the legal status surface (blocking reacceptance vs
    // opted-out state), so drop this user's cached status read.
    invalidateStatusCache(request);
    if (purposes.length === 1) return NextResponse.json(results[0]);
    return NextResponse.json({ ok: results.every((result) => result.ok) });
  } catch (error) {
    if (error instanceof Error && error.message === "Unauthorized") {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }
    console.error("Legal consent update error:", error);
    return NextResponse.json({ error: "Failed to update consent" }, { status: 500 });
  }
}
