import { NextRequest, NextResponse } from "next/server";
import { createClient } from "@/lib/supabase/server";
import { ipKey, rateLimit, rateLimitedResponse } from "@/lib/rate-limit";
import { getLegalStatusData } from "@/lib/legal";
import { isSessionCookieName } from "@/lib/cookies";

function hasSessionCookie(request: NextRequest): boolean {
  return Array.from(request.cookies.getAll()).some((c) => isSessionCookieName(c.name));
}

export async function GET(request: NextRequest) {
  try {
    if (!hasSessionCookie(request)) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }

    const ip = ipKey(request);
    const rl = await rateLimit({ key: `legal-status:${ip}`, limit: 30, windowMs: 60_000 });
    if (!rl.ok) return rateLimitedResponse(rl.retryAfterMs ?? 60_000);

    const supabase = await createClient();
    const status = await getLegalStatusData(supabase);

    const { data: acceptanceRows } = await supabase
      .from("user_agreement_acceptances")
      .select(
        "documentId:document_id, versionId:document_version_id, acceptedAt:accepted_at, source, doc:legal_documents(slug, title), ver:legal_document_versions(version)"
      )
      .order("acceptedAt", { ascending: false });

    const acceptances = (acceptanceRows ?? []).map((row) => {
      const doc = (Array.isArray(row.doc) ? row.doc[0] : row.doc) ?? null;
      const ver = (Array.isArray(row.ver) ? row.ver[0] : row.ver) ?? null;
      return {
        documentId: row.documentId,
        versionId: row.versionId,
        acceptedAt: row.acceptedAt,
        source: row.source,
        slug: doc?.slug ?? "",
        title: doc?.title ?? "",
        version: ver?.version ?? null,
      };
    });

    return NextResponse.json(
      { status, acceptances },
      {
        headers: {
          "Cache-Control": "no-store, private",
        },
      }
    );
  } catch (error) {
    if (error instanceof Error && error.message === "Unauthorized") {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }
    if (!hasSessionCookie(request)) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }
    console.error("Legal status API error:", error);
    return NextResponse.json({ error: "Failed to fetch legal status" }, { status: 500 });
  }
}
