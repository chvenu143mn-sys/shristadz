import { NextRequest, NextResponse } from "next/server";
import { createClient } from "@/lib/supabase/server";
import { requireAuth } from "@/lib/session";
import { ipKey, rateLimit, rateLimitedResponse } from "@/lib/rate-limit";
import { acceptLegalVersion } from "@/lib/legal";
import { invalidateStatusCache } from "@/lib/legal-status-cache";

const LEGAL_SOURCES = new Set([
  "SIGNUP",
  "ONBOARDING",
  "POPUP",
  "SETTINGS",
  "UPLOAD",
  "ADMIN",
  "OTHER",
]);

const ACCEPTANCE_METHODS = new Set(["CHECKBOX", "BUTTON", "LINK", "API", "OTHER"]);

export async function POST(request: NextRequest) {
  try {
    const ip = ipKey(request);
    const rl = await rateLimit({ key: `legal-accept:${ip}`, limit: 20, windowMs: 60_000 });
    if (!rl.ok) return rateLimitedResponse(rl.retryAfterMs ?? 60_000);

    const user = await requireAuth();
    const supabase = await createClient();

    const body = await request.json().catch(() => null);
    const documentId = body?.documentId;
    const versionId = body?.versionId;
    const source = body?.source;
    const acceptanceMethod = body?.acceptanceMethod ?? "BUTTON";

    if (typeof documentId !== "string" || typeof versionId !== "string") {
      return NextResponse.json({ error: "documentId and versionId required" }, { status: 400 });
    }
    if (typeof source !== "string" || !LEGAL_SOURCES.has(source)) {
      return NextResponse.json({ error: "Invalid source" }, { status: 400 });
    }
    if (typeof acceptanceMethod !== "string" || !ACCEPTANCE_METHODS.has(acceptanceMethod)) {
      return NextResponse.json({ error: "Invalid acceptanceMethod" }, { status: 400 });
    }

    const result = await acceptLegalVersion(supabase, {
      documentId,
      versionId,
      source,
      acceptanceMethod,
    });
    invalidateStatusCache(request);

    if (!result.ok) {
      return NextResponse.json({ error: "Failed to accept legal version" }, { status: 400 });
    }

    return NextResponse.json(result);
  } catch (error) {
    if (error instanceof Error && error.message === "Unauthorized") {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }
    console.error("Legal accept API error:", error);
    return NextResponse.json({ error: "Failed to accept legal version" }, { status: 500 });
  }
}
