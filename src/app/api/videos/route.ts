import { NextResponse } from "next/server";
import { createClient } from "@/lib/supabase/server";
import { getCurrentUser } from "@/lib/session";
import { uploadStorageFile, streamUrls } from "@/lib/bunny";
import {
  detectImageType,
  isValidGuid,
  mimeForImageExt,
} from "@/lib/validate";
import { detectAffiliate, isAllowedProductUrl, isKnownMarketplace, parseStore, sanitizeProductUrl } from "@/lib/product-url";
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
    const disclosure = String(formData.get("disclosure") ?? "").trim().toUpperCase();
    const goodFor = String(formData.get("goodFor") ?? "").trim().slice(0, 120);
    const skipIf = String(formData.get("skipIf") ?? "").trim().slice(0, 120);
    const urlChecked = String(formData.get("urlChecked") ?? "").trim() === "true";
    const contentType = String(formData.get("contentType") ?? "").trim().toUpperCase();
    const skinTypes = String(formData.get("skinTypes") ?? "")
      .split(",")
      .map((s) => s.trim().toUpperCase())
      .filter(Boolean)
      .slice(0, 5);
    const concerns = String(formData.get("concerns") ?? "")
      .split(",")
      .map((s) => s.trim().toUpperCase())
      .filter(Boolean)
      .slice(0, 5);
    const priceBand = String(formData.get("priceBand") ?? "").trim().toUpperCase();

    const legacyPaidPartnership = formData.get("paidPartnership") != null
      && String(formData.get("paidPartnership") ?? "").trim() === "true";

    if (!guid || !caption || !categorySlug) {
      return NextResponse.json(
        { error: { code: "VALIDATION_ERROR", message: "Upload id, caption and category are required" } },
        { status: 400 }
      );
    }
    if (!productTitle || !productUrl) {
      return NextResponse.json(
        { error: { code: "VALIDATION_ERROR", message: "Every review needs a linked product" } },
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
    if (cleanProductUrl && !isAllowedProductUrl(cleanProductUrl)) {
      return NextResponse.json(
        {
          error: {
            code: "VALIDATION_ERROR",
            message:
              "Product links must be secure (https) and point to an approved marketplace such as Amazon, Flipkart, Myntra, or Meesho",
          },
        },
        { status: 400 }
      );
    }
    if (productPrice && !/^[0-9]+(\.[0-9]{1,2})?$/.test(productPrice)) {
      return NextResponse.json(
        { error: { code: "VALIDATION_ERROR", message: "Product price is not valid" } },
        { status: 400 }
      );
    }

    const DISCLOSURES = ["SELF_PURCHASED", "AFFILIATE", "PAID_PARTNERSHIP"] as const;
    const effectiveDisclosure = legacyPaidPartnership ? "PAID_PARTNERSHIP" : disclosure;
    if (effectiveDisclosure && !(DISCLOSURES as readonly string[]).includes(effectiveDisclosure)) {
      return NextResponse.json(
        { error: { code: "VALIDATION_ERROR", message: "Disclosure is not valid" } },
        { status: 400 }
      );
    }

    const CONTENT_TYPES = ["REVIEW", "DUPE", "HAUL", "GRWM", "TUTORIAL", "DEMO"] as const;
    const effectiveContentType = contentType && (CONTENT_TYPES as readonly string[]).includes(contentType)
      ? contentType
      : "REVIEW";

    const PRICE_BANDS = ["UNDER_300", "UNDER_500", "UNDER_1000", "UNDER_2000", "ABOVE_2000"] as const;
    const effectivePriceBand = priceBand && (PRICE_BANDS as readonly string[]).includes(priceBand)
      ? priceBand
      : null;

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
    // New commerce params require migration 202608200001 to be applied first.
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
      p_product_real_image_url: (formData.get("productRealImage") as string) ?? null,
      p_is_affiliate: detectAffiliate((formData.get("productUrl") as string) ?? ""),
      p_disclosure: effectiveDisclosure || null,
      p_good_for: goodFor || null,
      p_skip_if: skipIf || null,
      p_store_name: cleanProductUrl ? (parseStore(cleanProductUrl)?.name ?? null) : null,
      p_url_checked: urlChecked && isKnownMarketplace(cleanProductUrl || "https://x.invalid/"),
      p_content_type: effectiveContentType,
      p_skin_types: skinTypes,
      p_concerns: concerns,
      p_price_band: effectivePriceBand,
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

    // Commercial-content disclosure (commercial-content-policy): record AFTER the
    // video is created so the disclosure row references a real video id. Best-effort —
    // a disclosure failure must not fail the publish, but it is logged for compliance.
    if (
      (effectiveDisclosure === "PAID_PARTNERSHIP" || effectiveDisclosure === "AFFILIATE") &&
      data?.id
    ) {
      try {
        await recordCommercialDisclosure(supabase, {
          videoId: data.id,
          disclosureType: effectiveDisclosure,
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