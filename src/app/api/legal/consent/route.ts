import { NextRequest, NextResponse } from "next/server";
import { createHash } from "node:crypto";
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
  const started = Date.now();
  let userHash = "anon";
  let purposes: string[] = [];
  let action = "withdraw";
  let outcome = "error";
  try {
    const ip = ipKey(request);
    const bodyPromise = request.json().catch(() => null);
    const rl = await rateLimit({ key: `legal-consent:${ip}`, limit: 20, windowMs: 60_000 });
    if (!rl.ok) return rateLimitedResponse(rl.retryAfterMs ?? 60_000);

    const user = await requireAuth();
    userHash = createHash("sha256").update(user.id).digest("hex").slice(0, 16);
    const supabase = await createClient();
    const body = await bodyPromise;
    action = body?.action ?? "withdraw";

    const purposeValue: unknown = Array.isArray(body?.purposes) ? body.purposes : body?.purpose;
    if (Array.isArray(purposeValue)) {
      const valid = purposeValue.every((p) => typeof p === "string" && isConsentPurpose(p));
      if (!valid || purposeValue.length === 0) {
        console.log("[legal-consent]", { user: userHash, action, purposes: [], outcome: "invalid_purpose", latencyMs: Date.now() - started });
        return NextResponse.json({ error: "Valid purpose required" }, { status: 400 });
      }
      purposes = Array.from(new Set(purposeValue));
    } else if (typeof purposeValue === "string" && isConsentPurpose(purposeValue)) {
      purposes = [purposeValue];
    } else {
      console.log("[legal-consent]", { user: userHash, action, purposes: [], outcome: "invalid_purpose", latencyMs: Date.now() - started });
      return NextResponse.json({ error: "Valid purpose required" }, { status: 400 });
    }

    if (action !== "grant" && action !== "withdraw" && action !== "deny") {
      console.log("[legal-consent]", { user: userHash, action, purposes, outcome: "invalid_action", latencyMs: Date.now() - started });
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
    outcome = results.every((result) => result.ok) ? "ok" : "partial";
    console.log("[legal-consent]", { user: userHash, action, purposes, outcome, latencyMs: Date.now() - started });
    if (purposes.length === 1) return NextResponse.json(results[0]);
    return NextResponse.json({ ok: results.every((result) => result.ok) });
  } catch (error) {
    if (error instanceof Error && error.message === "Unauthorized") {
      console.log("[legal-consent]", { user: "anon", action, purposes, outcome: "unauthorized", latencyMs: Date.now() - started });
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }
    console.error("Legal consent update error:", error);
    console.log("[legal-consent]", { user: userHash, action, purposes, outcome: "error", latencyMs: Date.now() - started });
    return NextResponse.json({ error: "Failed to update consent" }, { status: 500 });
  }
}
