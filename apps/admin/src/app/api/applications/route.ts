import { NextRequest, NextResponse } from "next/server";
import { adminError } from "@/lib/api-error";
import { createAdminClient } from "@/lib/supabase/admin";
import { requireAdminOrResponse } from "@/lib/session";

type JoinedApplicant = {
  id: string;
  username: string;
  email: string | null;
  role: string | null;
  isAdmin: boolean;
};

const BRAND_SELECT =
  '*, applicant:User!BrandApplication_userId_fkey(id, username, email, role, "isAdmin")';
const CREATOR_SELECT =
  '*, applicant:User!CreatorApplication_userId_fkey(id, username, email, role, "isAdmin")';

function normalizeApplicant(raw: unknown): JoinedApplicant | null {
  if (Array.isArray(raw)) return (raw[0] as JoinedApplicant) ?? null;
  return (raw as JoinedApplicant) ?? null;
}

function fallbackApplicant(
  kind: "brand" | "creator",
  row: Record<string, unknown>
): JoinedApplicant {
  const name =
    kind === "creator" ? String(row.displayName ?? "") : String(row.brandName ?? "");
  return {
    id: String(row.userId ?? ""),
    username: name.toLowerCase(),
    email:
      kind === "brand" && typeof row.contactEmail === "string" ? row.contactEmail : null,
    role: null,
    isAdmin: false,
  };
}

export async function GET(request: NextRequest) {
  try {
    const auth = await requireAdminOrResponse(request);
    if ("error" in auth) return auth.error;
    const admin = createAdminClient();
    const { searchParams } = new URL(request.url);
    const kindFilter = searchParams.get("kind");
    const statusFilter = searchParams.get("status");

    const { data: brands, error: brandError } = await admin
      .from("BrandApplication")
      .select(BRAND_SELECT)
      .order("createdAt", { ascending: false });
    if (brandError) throw brandError;

    const { data: creators, error: creatorError } = await admin
      .from("CreatorApplication")
      .select(CREATOR_SELECT)
      .order("createdAt", { ascending: false });
    if (creatorError) throw creatorError;

    const brandRows = (brands ?? []).map((row: Record<string, any>) => ({
      kind: "brand" as const,
      id: row.id,
      userId: row.userId,
      status: row.status,
      rejectionReason: row.rejectionReason ?? null,
      createdAt: row.createdAt,
      payload: {
        brandName: row.brandName ?? null,
        website: row.website ?? null,
        category: row.category ?? null,
        contactEmail: row.contactEmail ?? null,
        pitch: row.pitch ?? null,
      },
      applicant: normalizeApplicant(row.applicant) ?? fallbackApplicant("brand", row),
    }));

    const creatorRows = (creators ?? []).map((row: Record<string, any>) => ({
      kind: "creator" as const,
      id: row.id,
      userId: row.userId,
      status: row.status,
      rejectionReason: row.rejectionReason ?? null,
      createdAt: row.createdAt,
      payload: {
        displayName: row.displayName ?? null,
        tagline: row.tagline ?? null,
        bio: row.bio ?? null,
        categoryId: row.categoryId ?? null,
        instagramHandle: row.instagramHandle ?? null,
        youtubeHandle: row.youtubeHandle ?? null,
        websiteUrl: row.websiteUrl ?? null,
        contentSampleUrl: row.contentSampleUrl ?? null,
        contentSampleType: row.contentSampleType ?? null,
      },
      applicant: normalizeApplicant(row.applicant) ?? fallbackApplicant("creator", row),
    }));

    let applications: Array<(typeof brandRows)[number] | (typeof creatorRows)[number]> = [
      ...brandRows,
      ...creatorRows,
    ];
    if (kindFilter === "brand" || kindFilter === "creator") {
      applications = applications.filter((a) => a.kind === kindFilter);
    }
    if (statusFilter) {
      applications = applications.filter((a) => a.status === statusFilter);
    }
    applications.sort(
      (a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime()
    );

    return NextResponse.json({ applications });
  } catch (error) {
    console.error("Admin applications API error:", error);
    return adminError(request, "Failed to fetch applications", 500);
  }
}
