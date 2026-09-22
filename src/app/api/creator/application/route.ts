import { NextResponse } from "next/server";
import { getCurrentUser } from "@/lib/session";
import { createClient } from "@/lib/supabase/server";
import { ipKey, rateLimit, rateLimitedResponse, SIGNUP } from "@/lib/rate-limit";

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

    const {
      displayName,
      tagline,
      bio,
      categoryId,
      instagramHandle,
      youtubeHandle,
      websiteUrl,
      contentSampleUrl,
      contentSampleType,
      portfolioUrls,
    } = body;

    if (!displayName || typeof displayName !== "string" || displayName.trim().length < 2) {
      return NextResponse.json(
        { error: { code: "VALIDATION", message: "Display name must be at least 2 characters" } },
        { status: 400 }
      );
    }

    if (displayName.trim().length > 50) {
      return NextResponse.json(
        { error: { code: "VALIDATION", message: "Display name must be 50 characters or less" } },
        { status: 400 }
      );
    }

    const portfolio = Array.isArray(portfolioUrls)
      ? portfolioUrls.filter((u: unknown) => typeof u === "string" && u.length > 0).slice(0, 10)
      : [];

    const supabase = await createClient();

    const { data, error } = await supabase.rpc("submit_creator_application", {
      p_user_id: user.id,
      p_display_name: displayName.trim(),
      p_tagline: tagline ?? null,
      p_bio: bio ?? null,
      p_category_id: categoryId ?? null,
      p_instagram_handle: instagramHandle ?? null,
      p_youtube_handle: youtubeHandle ?? null,
      p_website_url: websiteUrl ?? null,
      p_content_sample_url: contentSampleUrl ?? null,
      p_content_sample_type: contentSampleType ?? null,
      p_portfolio_urls: portfolio,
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
