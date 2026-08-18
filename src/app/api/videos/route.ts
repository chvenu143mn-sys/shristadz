import { NextResponse } from "next/server";
import { createClient } from "@/lib/supabase/server";
import { getCurrentUser } from "@/lib/session";
import { uploadStorageFile, streamUrls } from "@/lib/bunny";
import {
  detectImageType,
  isHttpUrl,
  isValidGuid,
  mimeForImageExt,
} from "@/lib/validate";
import { detectAffiliate, sanitizeProductUrl } from "@/lib/product-url";
import { apiError } from "@/lib/http";
import { recordCommercialDisclosure } from "@/lib/legal";

const MAX_COVER_BYTES = 5 * 1024 * 1024;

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
    const productTitle = String(formData.get("productTitle") ?? "").trim().slice(0, 120);
    const productUrl = String(formData.get("productUrl") ?? "").trim().slice(0, 2048);
    const productPrice = String(formData.get("productPrice") ?? "").trim().slice(0, 40);
    const cover = formData.get("cover") as File | null;
    const paidPartnership = String(formData.get("paidPartnership") ?? "").trim() === "true";

    if (!guid || !caption || !categorySlug) {
      return NextResponse.json(
        { error: { code: "VALIDATION_ERROR", message: "Upload id, caption and category are required" } },
        { status: 400 }
      );
    }
    if (!isValidGuid(guid) || caption.length > 200) {
      return NextResponse.json(
        { error: { code: "VALIDATION_ERROR", message: "Upload id or caption is too long" } },
        { status: 400 }
      );
    }
    const cleanProductUrl = productUrl ? sanitizeProductUrl(productUrl) : "";
    if (cleanProductUrl && !isHttpUrl(cleanProductUrl)) {
      return NextResponse.json(
        { error: { code: "VALIDATION_ERROR", message: "Product link must be a valid http(s) URL" } },
        { status: 400 }
      );
    }
    if (productPrice && !/^[0-9]+(\.[0-9]{1,2})?$/.test(productPrice)) {
      return NextResponse.json(
        { error: { code: "VALIDATION_ERROR", message: "Product price is not valid" } },
        { status: 400 }
      );
    }

    const urls = streamUrls(guid);

    let thumbnailUrl: string | null = null;
    if (cover && cover.size > 0) {
      if (cover.size > MAX_COVER_BYTES) {
        return NextResponse.json(
          { error: { code: "VALIDATION_ERROR", message: "Cover image must be smaller than 5 MB" } },
          { status: 400 }
        );
      }
      try {
        const signatureExt = detectImageType(await cover.arrayBuffer());
        if (!signatureExt) {
          return NextResponse.json(
            { error: { code: "VALIDATION_ERROR", message: "Cover image content is not a valid image" } },
            { status: 400 }
          );
        }
        const contentType = mimeForImageExt(signatureExt)!;
        thumbnailUrl = await uploadStorageFile(`covers/${guid}.${signatureExt}`, cover, contentType);
      } catch {
        thumbnailUrl = null;
      }
    }

    // Moderation contract: publish_video (security definer) inserts the row with
    // status 'PENDING' / contentType 'REVIEW'. Only admin moderation promotes it to 'PUBLISHED'.
    const { data, error } = await supabase.rpc("publish_video", {
      p_guid: guid,
      p_title: caption,
      p_description: caption,
      p_video_url: urls.hls,
      p_thumbnail_url: thumbnailUrl ?? urls.thumbnail,
      p_category_slug: categorySlug,
      p_product_title: productTitle || null,
      p_product_url: cleanProductUrl || null,
      p_product_price: productPrice || null,
      p_product_description: (formData.get("productDescription") as string) ?? null,
      p_product_image_url: (formData.get("productImage") as string) ?? null,
      p_is_affiliate: detectAffiliate((formData.get("productUrl") as string) ?? ""),
    });

    if (error) {
      const msg = error.message;
      if (msg.toLowerCase().includes("unknown category")) {
        return NextResponse.json(
          { error: { code: "VALIDATION_ERROR", message: "Unknown category" } },
          { status: 400 }
        );
      }
      if (msg.toLowerCase().includes("upload session not found")) {
        return NextResponse.json(
          { error: { code: "VALIDATION_ERROR", message: "Upload session is not valid for this account" } },
          { status: 400 }
        );
      }
      throw error;
    }

    // Paid partnership disclosure (commercial-content-policy): record AFTER the
    // video is created so the disclosure row references a real video id. Best-effort —
    // a disclosure failure must not fail the publish, but it is logged for compliance.
    if (paidPartnership && data?.id) {
      try {
        await recordCommercialDisclosure(supabase, {
          videoId: data.id,
          disclosureType: "PAID_PARTNERSHIP",
        });
      } catch (disclosureError) {
        console.error("[publish] disclosure record failed", disclosureError);
      }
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
    return apiError(request, "Upload failed. Try again.", 500, "INTERNAL");
  }
}