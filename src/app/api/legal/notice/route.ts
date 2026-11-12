import { NextRequest, NextResponse } from "next/server";
import { createClient } from "@/lib/supabase/server";
import { requireAuth } from "@/lib/session";
import { ipKey, rateLimit, rateLimitedResponse } from "@/lib/rate-limit";
import { acknowledgeNotice } from "@/lib/legal";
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

const LEGAL_GUARD_RESPONSES: Record<string, { status: number; code: string; error: string }> = {
  "version is not in effect": {
    status: 409,
    code: "VERSION_NOT_IN_EFFECT",
    error: "That version is no longer open for acknowledgment",
  },
  "invalid version": {
    status: 409,
    code: "VERSION_NOT_IN_EFFECT",
    error: "That policy version no longer exists",
  },
  "document is not accepting agreements": {
    status: 409,
    code: "DOCUMENT_CLOSED",
    error: "That document is no longer accepting acknowledgments",
  },
  "document is not a notice": {
    status: 409,
    code: "DOCUMENT_NOT_A_NOTICE",
    error: "That document is not a notice",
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

function validRequestId(value: unknown): value is string {
  return typeof value === "string" && value.length > 0 && value.length <= 64;
}

export async function POST(request: NextRequest) {
  try {
    const ip = ipKey(request);
    const rl = await rateLimit({ key: `legal-notice:${ip}`, limit: 20, windowMs: 60_000 });
    if (!rl.ok) return rateLimitedResponse(rl.retryAfterMs ?? 60_000);

    const user = await requireAuth();
    const supabase = await createClient();

    const body = await request.json().catch(() => null);
    const documentId = body?.documentId;
    const versionId = body?.versionId;
    const source = body?.source;
    const acceptanceMethod = body?.acceptanceMethod ?? "BUTTON";
    const requestId = body?.requestId;

    if (typeof documentId !== "string" || typeof versionId !== "string") {
      return NextResponse.json({ error: "documentId and versionId required" }, { status: 400 });
    }
    if (typeof source !== "string" || !LEGAL_SOURCES.has(source)) {
      return NextResponse.json({ error: "Invalid source" }, { status: 400 });
    }
    if (typeof acceptanceMethod !== "string" || !ACCEPTANCE_METHODS.has(acceptanceMethod)) {
      return NextResponse.json({ error: "Invalid acceptanceMethod" }, { status: 400 });
    }
    if (requestId !== undefined && requestId !== null && !validRequestId(requestId)) {
      return NextResponse.json({ error: "Invalid requestId" }, { status: 400 });
    }

    const result = await acknowledgeNotice(supabase, {
      documentId,
      versionId,
      source,
      acceptanceMethod,
      requestId: typeof requestId === "string" ? requestId : undefined,
    });
    invalidateStatusCache(request);

    if (!result.ok) {
      return NextResponse.json({ error: "Failed to acknowledge notice" }, { status: 400 });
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
    console.error("Legal notice API error:", error);
    return NextResponse.json({ error: "Failed to acknowledge notice" }, { status: 500 });
  }
}
