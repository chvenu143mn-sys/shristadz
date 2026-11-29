import { NextRequest, NextResponse } from "next/server";
import { jsonError } from "@/lib/http";
import { createClient } from "@/lib/supabase/server";
import { SupabaseClient } from "@supabase/supabase-js";

const MAX_DESCRIPTION_LENGTH = 500;
const MAX_BRAND_NAME_LENGTH = 80;
const MIN_BRAND_NAME_LENGTH = 3;

type Category = { id: string; slug: string; name: string };
type Supabase = SupabaseClient<any, any, any>;

async function getCategoryBySlug(supabase: Supabase, slug: string): Promise<Category | null> {
  const { data, error } = await supabase.from("Category").select("id, slug, name").eq("slug", slug).maybeSingle();
  if (error || !data) return null;
  return data as Category;
}

async function upsertBrandProfile(
  supabase: Supabase,
  userId: string,
  brandName: string,
  categoryId: string,
  website: string | null,
  description: string | null
) {
  return supabase.from("BrandProfile").upsert(
    {
      id: userId,
      userId,
      brandName,
      categoryId,
      website,
      description,
      // updatedAt is NOT NULL with no default in the live schema; omitting it
      // makes every successful insert fail with a null-value violation.
      updatedAt: new Date().toISOString(),
    },
    { onConflict: "userId" }
  );
}

export async function POST(request: NextRequest) {
  try {
    const supabase = await createClient();
    const { data: authData } = await supabase.auth.getUser();

    if (!authData.user) {
      return jsonError("Authentication required", 401);
    }

    const user = authData.user;
    // §14 rule: a brand profile is only meaningful for BRAND accounts — the
    // deal RLS requires role='BRAND' AND brand_profile_complete(), and
    // submit/review_brand_application reject everyone else (ADMIN,
    // SUSPENDED). The role is read from the public User table: auth.users.role
    // is always "authenticated" and app_metadata carries no role, so the auth
    // claim object can never be used as the role source.
    const { data: userRow } = await supabase.from("User").select("role").eq("id", user.id).maybeSingle();
    if (userRow?.role !== "BRAND") {
      return jsonError("Only brand accounts can complete their profile", 403);
    }

    const formData = await request.formData();
    const brandName = (formData.get("brandName") as string | null ?? "").trim();
    const categorySlug = (formData.get("category") as string | null ?? "").trim();
    const website = (formData.get("website") as string | null ?? "").trim() || null;
    const description = (formData.get("description") as string | null ?? "").trim() || null;

    if (brandName.length < MIN_BRAND_NAME_LENGTH || brandName.length > MAX_BRAND_NAME_LENGTH) {
      return jsonError(`Brand name must be ${MIN_BRAND_NAME_LENGTH}-${MAX_BRAND_NAME_LENGTH} characters`, 400);
    }

    if (!categorySlug) {
      return jsonError("Category is required", 400);
    }

    const category = await getCategoryBySlug(supabase, categorySlug);
    if (!category) {
      return jsonError("Category not found", 400);
    }

    if (website && !website.startsWith("https://")) {
      return jsonError("Website must start with https://", 400);
    }

    if (description && description.length > MAX_DESCRIPTION_LENGTH) {
      return jsonError(`Description must be ${MAX_DESCRIPTION_LENGTH} characters or less`, 400);
    }

    // Check for duplicate brand name (case-insensitive, excluding self)
    const { data: existing, error: dupCheckError } = await supabase
      .from("BrandProfile")
      .select("userId")
      .neq("userId", user.id)
      .ilike("brandName", brandName)
      .maybeSingle();

    if (dupCheckError) {
      console.error("[brand/profile] duplicate check error:", dupCheckError);
      return jsonError("Failed to save brand profile", 500);
    }

    if (existing) {
      return jsonError("A brand with that name already exists. Please choose a different one.", 409);
    }

    const { error } = await upsertBrandProfile(supabase, user.id, brandName, category.id, website, description);

    if (error) {
      console.error("[brand/profile] upsert failed:", error);
      return jsonError("Failed to save brand profile", 500);
    }

    return NextResponse.json({ ok: true });
  } catch (error) {
    console.error("[brand/profile] unexpected error:", error);
    return jsonError("An unexpected error occurred", 500);
  }
}