import { NextResponse } from "next/server";
import { getCurrentUser } from "@/lib/session";
import { createClient } from "@/lib/supabase/server";
import { ipKey, rateLimit, rateLimitedResponse, SIGNUP } from "@/lib/rate-limit";
import { validateCreatorApplicationFields } from "@/lib/applications";
import { getServiceLegalRequirements } from "@/lib/legal";
import {
  isMinorAccount,
  GUARDIAN_CONFIRMATION_CODE,
  GUARDIAN_CONFIRMATION_MESSAGE,
} from "@/lib/minor-guard";
import type { Json } from "@/types/database.types";

export async function GET(request: Request) {
  try {
    const user = await getCurrentUser();
    if (!user) {
      return NextResponse.json({ error: { code: "UNAUTHORIZED", message: "Sign in to continue" } }, { status: 401 });
    }

    const supabase = await createClient();
    const { data, error } = await supabase.rpc("get_my_creator_application");

    if (error) throw error;

    const application = Array.isArray(data) && data.length > 0 ? data[0] : null;

    return NextResponse.json({ application });
  } catch (err) {
    console.error("[creator/application] GET error:", err);
    return NextResponse.json(
      { error: { code: "INTERNAL", message: "Failed to load application" } },
      { status: 500 }
    );
  }
}

export async function POST(request: Request) {
  try {
    const user = await getCurrentUser();
    if (!user) {
      return NextResponse.json({ error: { code: "UNAUTHORIZED", message: "Sign in to continue" } }, { status: 401 });
    }

    const rateCheck = await rateLimit({ key: `creator-app:user:${user.id}`, ...SIGNUP });
    if (!rateCheck.ok) {
      return rateLimitedResponse(rateCheck.retryAfterMs ?? 3600_000, "Too many applications, try again later");
    }

    const body = await request.json().catch(() => ({}));

    const validated = validateCreatorApplicationFields(body);
    if (!validated.ok) {
      return NextResponse.json(
        { error: { code: "VALIDATION", message: validated.error } },
        { status: 400 }
      );
    }

    const v = validated.value;
    const supabase = await createClient();

    const serviceReqs = await getServiceLegalRequirements(supabase, "CREATOR_ONBOARDING");
    const pendingLegal = serviceReqs.filter((d) => d.status === "NOT_ACCEPTED");
    if (pendingLegal.length > 0) {
      return NextResponse.json(
        {
          error: {
            code: "LEGAL_REQUIREMENT_PENDING",
            message: "Accept the required policies before continuing",
            documents: pendingLegal,
          },
        },
        { status: 409 }
      );
    }

    // Under-18 accounts need a guardian confirmation to enter the creator
    // contract. Soft gate: one checkbox in the form, nothing else changes.
    if ((await isMinorAccount(supabase, user.id)) && body?.guardianConsent !== true) {
      return NextResponse.json(
        {
          error: {
            code: GUARDIAN_CONFIRMATION_CODE,
            message: GUARDIAN_CONFIRMATION_MESSAGE,
          },
        },
        { status: 403 }
      );
    }

    // Presence-aware RPC payload: only keys the client sent are included.
    // Omitted = preserve (resubmission) / default (first submission); blank or
    // explicit null = clear; value = update.
    const p_data: Json = {
      p_user_id: user.id,
      p_display_name: v.displayName,
    };
    const FIELD_TO_PARAM: Record<string, string> = {
      tagline: "p_tagline",
      bio: "p_bio",
      categoryId: "p_category_id",
      instagramHandle: "p_instagram_handle",
      youtubeHandle: "p_youtube_handle",
      websiteUrl: "p_website_url",
      contentSampleUrl: "p_content_sample_url",
      contentSampleType: "p_content_sample_type",
      portfolioUrls: "p_portfolio_urls",
      audienceSize: "p_audience_size",
      contentLanguages: "p_content_languages",
      contentFormats: "p_content_formats",
      publishFrequency: "p_publish_frequency",
      productExperience: "p_product_experience",
      motivation: "p_motivation",
      equipment: "p_equipment",
    };
    for (const [field, param] of Object.entries(FIELD_TO_PARAM)) {
      const value = v[field as keyof typeof v];
      if (value !== undefined) (p_data as Record<string, unknown>)[param] = value;
    }

    const { data, error } = await supabase.rpc("submit_creator_application_v2", { p_data });

    if (error) {
      console.error("[creator/application] submit error:", error);
      return NextResponse.json(
        { error: { code: "SUBMIT_FAILED", message: "Could not submit your application" } },
        { status: 500 }
      );
    }

    return NextResponse.json({ data });
  } catch (err) {
    console.error("[creator/application] POST error:", err);
    return NextResponse.json(
      { error: { code: "INTERNAL", message: "Failed to submit application" } },
      { status: 500 }
    );
  }
}
