import { NextRequest, NextResponse } from "next/server";
import { jsonError } from "@/lib/http";
import { createClient } from "@/lib/supabase/server";
import { getLegalDocumentData } from "@/lib/legal";

const SLUG_PATTERN = /^[a-z0-9][a-z0-9-]{1,63}$/;

export async function GET(
  request: NextRequest,
  { params }: { params: Promise<{ slug: string }> }
) {
  try {
    const { slug } = await params;
    if (!SLUG_PATTERN.test(slug)) {
      return jsonError("Not found", 404);
    }

    const supabase = await createClient();
    const doc = await getLegalDocumentData(supabase, slug);

    if (!doc?.document || !doc.version) {
      return jsonError("Not found", 404);
    }

    return NextResponse.json(doc, {
      headers: {
        "Cache-Control": "public, s-maxage=300, stale-while-revalidate=600",
      },
    });
  } catch (error) {
    console.error("Legal document API error:", error);
    return jsonError("Failed to fetch legal document", 500);
  }
}
