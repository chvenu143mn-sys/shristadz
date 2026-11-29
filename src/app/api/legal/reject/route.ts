import { NextRequest, NextResponse } from "next/server";
import { createClient } from "@/lib/supabase/server";
import { requireAuth } from "@/lib/session";
import { ipKey, rateLimit, rateLimitedResponse } from "@/lib/rate-limit";
import { isUuid } from "@/lib/validate";
import { rejectLegalPolicy } from "@/lib/legal";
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

// Same guard responses as /api/legal/accept: an invalid/superseded version or
// a closed/non-applicable document is an answer, not a fault.
const LEGAL_GUARD_RESPONSES: Record<string, { status: number; code: string; error: string }> = {
  "version is not in effect": {
    status: 409,
    code: "VERSION_NOT_IN_EFFECT",
    error: "That version is no longer open for decisions",
  },
  "invalid version": {
    status: 409,
    code: "VERSION_NOT_IN_EFFECT",
    error: "That policy version no longer exists",
  },
  "document is not accepting agreements": {
    status: 409,
    code: "DOCUMENT_CLOSED",
    error: "That document is no longer accepting decisions",
  },
  "document is a notice; notices cannot be rejected": {
    status: 409,
    code: "DOCUMENT_IS_A_NOTICE",
    error: "That document is a notice — it cannot be rejected",
  },
  "document does not apply to this account": {
    status: 403,
    code: "DOCUMENT_NOT_APPLICABLE",
    error: "That document does not apply to your account",
  },
};

function legalGuardResponse(error: unknown): { status: number; code: string; error: string } | null {
  if (typeof error !== "object" || error === null) return null;
  const message = (error as { message?: unknown }).message;
  if (typeof message !== "string") return null;
  return LEGAL_GUARD_RESPONSES[message] ?? null;
}

export async function POST(request: NextRequest) {
  try {
    const ip = ipKey(request);
    const rl = await rateLimit({ key: `legal-reject:${ip}`, limit: 20, windowMs: 60_000 });
    if (!rl.ok) return rateLimitedResponse(rl.retryAfterMs ?? 60_000);

    const user = await requireAuth();
    const supabase = await createClient();

    const body = await request.json().catch(() => null);
    const documentId = body?.documentId;
    const versionId = body?.versionId;
    const source = body?.source;
    const acceptanceMethod = body?.acceptanceMethod ?? "BUTTON";

    if (!isUuid(documentId) || !isUuid(versionId)) {
      return NextResponse.json({ error: "documentId and versionId must be UUIDs" }, { status: 400 });
    }
    if (typeof source !== "string" || !LEGAL_SOURCES.has(source)) {
      return NextResponse.json({ error: "Invalid source" }, { status: 400 });
    }
    if (typeof acceptanceMethod !== "string" || !ACCEPTANCE_METHODS.has(acceptanceMethod)) {
      return NextResponse.json({ error: "Invalid acceptanceMethod" }, { status: 400 });
    }

    const result = await rejectLegalPolicy(supabase, {
      documentId,
      versionId,
      source,
      acceptanceMethod,
    });
    invalidateStatusCache(request);

    if (!result.ok) {
      return NextResponse.json({ error: "Failed to record policy rejection" }, { status: 400 });
    }

    return NextResponse.json(result);
  } catch (error) {
    if (error instanceof Error && error.message === "Unauthorized") {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }
    const guard = legalGuardResponse(error);
    if (guard) {
      invalidateStatusCache(request);
      const { status, ...body } = guard;
      return NextResponse.json(body, { status });
    }
    console.error("Legal reject API error:", error);
    return NextResponse.json({ error: "Failed to record policy rejection" }, { status: 500 });
  }
}
