import { NextRequest, NextResponse } from "next/server";
import { createClient } from "@/lib/supabase/server";
import { requireAuth } from "@/lib/session";
import { ipKey, rateLimit, rateLimitedResponse } from "@/lib/rate-limit";
import { getServiceLegalRequirements } from "@/lib/legal";

const REQUIREMENTS = { limit: 30, windowMs: 60_000 } as const;

export async function GET(request: NextRequest) {
  const rl = await rateLimit({ key: `billing-requirements:${ipKey(request)}`, ...REQUIREMENTS });
  if (!rl.ok) return rateLimitedResponse(rl.retryAfterMs ?? REQUIREMENTS.windowMs);

  try {
    await requireAuth();
  } catch {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  try {
    const supabase = await createClient();
    const requirements = await getServiceLegalRequirements(supabase, "SUBSCRIPTION");
    const pending = requirements.filter((d) => d.status === "NOT_ACCEPTED");
    return NextResponse.json({ requirements: pending });
  } catch (err) {
    console.error("[/api/billing/requirements]", err);
    return NextResponse.json({ error: "Failed to load billing requirements" }, { status: 500 });
  }
}
