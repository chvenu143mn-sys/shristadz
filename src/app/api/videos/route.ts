import { NextResponse } from "next/server";
import { createClient } from "@/lib/supabase/server";
import { getCurrentUser } from "@/lib/session";
import { uploadStorageFile, streamUrls } from "@/lib/bunny";

export async function POST(request: Request) {
  const user = await getCurrentUser();
  if (!user) {
    return NextResponse.json(
      { error: { code: "UNAUTHORIZED", message: "Sign in to upload" } },
      { status: 401 }
    );
  }

  try {
    const supabase = await createClient();
    const formData = await request.formData();
    const guid = String(formData.get("guid") ?? "").trim();
    const caption = String(formData.get("caption") ?? "").trim();
    const categorySlug = String(formData.get("category") ?? "").trim();
    const productTitle = String(formData.get("productTitle") ?? "").trim();
    const productUrl = String(formData.get("productUrl") ?? "").trim();
    const productPrice = String(formData.get("productPrice") ?? "").trim();
    const cover = formData.get("cover") as File | null;

    if (!guid || !caption || !categorySlug) {
      return NextResponse.json(
        { error: { code: "VALIDATION_ERROR", message: "Upload id, caption and category are required" } },
        { status: 400 }
      );
    }

    const urls = streamUrls(guid);

    let thumbnailUrl: string | null = null;
    if (cover && cover.size > 0) {
      try {
        const ext = cover.name.split(".").pop() ?? "jpg";
        thumbnailUrl = await uploadStorageFile(`covers/${guid}.${ext}`, cover, cover.type || "image/jpeg");
      } catch {
        thumbnailUrl = null;
      }
    }

    const { data, error } = await supabase.rpc("publish_video", {
      p_guid: guid,
      p_title: caption,
      p_description: caption,
      p_video_url: urls.hls,
      p_thumbnail_url: thumbnailUrl ?? urls.thumbnail,
      p_category_slug: categorySlug,
      p_product_title: productTitle || null,
      p_product_url: productUrl || null,
      p_product_price: productPrice || null,
    });

    if (error) {
      const msg = error.message;
      if (msg.toLowerCase().includes("unknown category")) {
        return NextResponse.json(
          { error: { code: "VALIDATION_ERROR", message: "Unknown category" } },
          { status: 400 }
        );
      }
      throw error;
    }

    return NextResponse.json(
      {
        data: {
          id: data?.id,
          guid,
          videoUrl: urls.hls,
          thumbnailUrl: urls.thumbnail,
        },
      },
      { status: 201 }
    );
  } catch (err) {
    console.error("[publish] error", err);
    return NextResponse.json(
      { error: { code: "INTERNAL", message: "Upload failed. Try again." } },
      { status: 500 }
    );
  }
}