import { NextRequest, NextResponse } from "next/server";
import { adminError } from "@/lib/api-error";
import { createAdminClient } from "@/lib/supabase/admin";
import { requireAdminWithRateLimit } from "@/lib/session";
import { clampInt, clampLimit } from "@/lib/validate";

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
const ELITE_SELECT =
  '*, applicant:User!EliteGrant_userId_fkey(id, username, email, role, "isAdmin")';

function normalizeApplicant(raw: unknown): JoinedApplicant | null {
  if (Array.isArray(raw)) return (raw[0] as JoinedApplicant) ?? null;
  return (raw as JoinedApplicant) ?? null;
}

function fallbackApplicant(
  kind: "brand" | "creator" | "elite",
  row: Record<string, unknown>
): JoinedApplicant {
  const name =
    kind === "creator"
      ? String(row.displayName ?? "")
      : kind === "brand"
        ? String(row.brandName ?? "")
        : // EliteGrant carries no display field of its own  -  the join supplies
          // the name. Fall back to the id so the cell is never blank.
          String(row.userId ?? "");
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
    const auth = await requireAdminWithRateLimit(request);
    if ("error" in auth) return auth.error;
    const admin = createAdminClient();
    const { searchParams } = new URL(request.url);
    const kindFilter = searchParams.get("kind");
    const statusFilter = searchParams.get("status");
    const q = searchParams.get("q")?.trim() ?? "";
    const page = clampInt(searchParams.get("page"), 1);
    const limit = clampLimit(searchParams.get("limit"), 100, 50);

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

    const { data: elites, error: eliteError } = await admin
      .from("EliteGrant")
      .select(ELITE_SELECT)
      .order("createdAt", { ascending: false });
    if (eliteError) throw eliteError;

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
        portfolioUrls: row.portfolioUrls ?? null,
        audienceSize: row.audienceSize ?? null,
        contentLanguages: row.contentLanguages ?? null,
        contentFormats: row.contentFormats ?? null,
        publishFrequency: row.publishFrequency ?? null,
        productExperience: row.productExperience ?? null,
        motivation: row.motivation ?? null,
        equipment: row.equipment ?? null,
      },
      applicant: normalizeApplicant(row.applicant) ?? fallbackApplicant("creator", row),
    }));

    const eliteRows = (elites ?? []).map((row: Record<string, any>) => ({
      kind: "elite" as const,
      id: row.id,
      userId: row.userId,
      status: row.state,
      // `feedback` doubles as the admin's approval note, so it must not be
      // rendered under a "rejection" label on rows that were approved.
      rejectionReason: row.state === "REJECTED" ? (row.feedback ?? null) : null,
      createdAt: row.createdAt,
      payload: {
        note: row.note ?? null,
        priorPlan: row.priorPlan ?? null,
        durationDays:
          row.durationDays == null ? null : `${row.durationDays} days`,
        validUntil: row.validUntil ?? null,
        grantedBy: row.grantedById ?? null,
      },
      applicant: normalizeApplicant(row.applicant) ?? fallbackApplicant("elite", row),
    }));

    let applications: Array<
      (typeof brandRows)[number] | (typeof creatorRows)[number] | (typeof eliteRows)[number]
    > = [...brandRows, ...creatorRows, ...eliteRows];
    if (kindFilter === "brand" || kindFilter === "creator" || kindFilter === "elite") {
      applications = applications.filter((a) => a.kind === kindFilter);
    }
    if (statusFilter) {
      applications = applications.filter((a) => a.status === statusFilter);
    }
    if (q) {
      const qLower = q.toLowerCase();
      applications = applications.filter((a) =>
        String(a.applicant?.username ?? "").toLowerCase().includes(qLower) ||
        String(a.applicant?.email ?? "").toLowerCase().includes(qLower) ||
        String(a.id ?? "").toLowerCase().includes(qLower) ||
        JSON.stringify(Object.values(a.payload)).toLowerCase().includes(qLower)
      );
    }
    applications.sort(
      (a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime()
    );

    const total = applications.length;
    const start = (page - 1) * limit;
    const paged = applications.slice(start, start + limit);

    return NextResponse.json({ applications: paged, total, page, limit });
  } catch (error) {
    console.error("Admin applications API error:", error);
    return adminError(request, "Failed to fetch applications", 500);
  }
}
