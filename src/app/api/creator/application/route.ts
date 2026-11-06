import { NextResponse } from "next/server";
import { getCurrentUser } from "@/lib/session";
import { createClient } from "@/lib/supabase/server";
import { ipKey, rateLimit, rateLimitedResponse, SIGNUP } from "@/lib/rate-limit";
import { validateCreatorApplicationFields } from "@/lib/applications";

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

    const { data, error } = await supabase.rpc("submit_creator_application_v2", {
      p_user_id: user.id,
      p_display_name: v.displayName,
      p_tagline: v.tagline,
      p_bio: v.bio,
      p_category_id: v.categoryId,
      p_instagram_handle: v.instagramHandle,
      p_youtube_handle: v.youtubeHandle,
      p_website_url: v.websiteUrl,
      p_content_sample_url: v.contentSampleUrl,
      p_content_sample_type: v.contentSampleType,
      p_portfolio_urls: v.portfolioUrls,
      p_audience_size: v.audienceSize,
      p_content_languages: v.contentLanguages,
      p_content_formats: v.contentFormats,
      p_publish_frequency: v.publishFrequency,
      p_product_experience: v.productExperience,
      p_motivation: v.motivation,
      p_equipment: v.equipment,
    });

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
