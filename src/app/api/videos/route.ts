import type { Json } from "@/types/database.types";
import { createHash } from "crypto";
import { NextResponse } from "next/server";
import { createClient } from "@/lib/supabase/server";
import { createAdminClient } from "@/lib/supabase/admin";
import { getCurrentUser } from "@/lib/session";
import { uploadStorageFile, deleteStorageFile, streamUrls } from "@/lib/bunny";
import {
  detectImageType,
  isValidGuid,
  mimeForImageExt,
} from "@/lib/validate";
import { detectAffiliate, isAllowedProductUrl, isKnownMarketplace, parseStore, sanitizeProductUrl } from "@/lib/product-url";
import { apiError } from "@/lib/http";
import { recordCommercialDisclosure } from "@/lib/legal";
import { creatorApprovalRequired, isApprovedCreator, releaseVideoUpload } from "@/lib/entitlements";
import { applyInitialRiskAssessment } from "@/lib/moderation-risk-apply";
import { ipKey, rateLimit, rateLimitedResponse, PUBLISH } from "@/lib/rate-limit";

const MAX_COVER_BYTES = 5 * 1024 * 1024;
const MAX_CAPTION_BYTES = 256 * 1024;

function isHttpsUrl(value: string): boolean {
  try {
    return new URL(value).protocol === "https:";
  } catch {
    return false;
  }
}

export async function POST(request: Request) {
  const user = await getCurrentUser();
  if (!user) {
    return NextResponse.json(
      { error: { code: "UNAUTHORIZED", message: "Sign in to upload" } },
      { status: 401 }
    );
  }

  try {
    const rl = await rateLimit({ key: `publish:${user.id}:${ipKey(request)}`, ...PUBLISH });
    if (!rl.ok) return rateLimitedResponse(rl.retryAfterMs ?? PUBLISH.windowMs);

    const supabase = await createClient();
    const formData = await request.formData();
    const guid = String(formData.get("guid") ?? "").trim();
    const caption = String(formData.get("caption") ?? "").trim();
    const categorySlug = String(formData.get("category") ?? "").trim();
    const cover = formData.get("cover") as File | null;
    const disclosure = String(formData.get("disclosure") ?? "").trim().toUpperCase();
    const goodFor = String(formData.get("goodFor") ?? "").trim().slice(0, 120);
    const skipIf = String(formData.get("skipIf") ?? "").trim().slice(0, 120);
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
    const audience = String(formData.get("audience") ?? "").trim().toLowerCase() === "followers" ? "followers" : "everyone";

    const hashtagsRaw = String(formData.get("hashtags") ?? "").trim();
    const pHashtags = hashtagsRaw
      .split(",")
      .map((s) => s.trim().toLowerCase())
      .filter((t) => t.length > 0 && t.length <= 100);

    const legacyPaidPartnership = formData.get("paidPartnership") != null
      && String(formData.get("paidPartnership") ?? "").trim() === "true";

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

    // M5: the guid must belong to a pending upload session owned by this user
    // BEFORE anything is written to storage. Previously the cover/caption were
    // uploaded first and ownership was only validated inside publish_video,
    // which meant an authenticated user could trigger transient writes to
    // covers/<any-format-valid-guid>.* (the path is cleaned up on failure, but
    // the write happened, and the ordering was wrong).
    const { data: session, error: sessionErr } = await supabase
      .from("VideoUpload")
      .select("guid,status")
      .eq("guid", guid)
      .eq("userId", user.id)
      .eq("status", "pending")
      .maybeSingle();
    if (sessionErr) throw sessionErr;
    if (!session) {
      return NextResponse.json(
        { error: { code: "UNAUTHORIZED", message: "Upload session not found for this account" } },
        { status: 403 }
      );
    }

    if (await creatorApprovalRequired()) {
      if (!(await isApprovedCreator(user.id))) {
        await releaseVideoUpload(user.id).catch(() => {});
        return NextResponse.json(
          { error: { code: "CREATOR_APPROVAL_REQUIRED", message: "Upload access requires an approved creator account. Check your application status in billing." } },
          { status: 403 }
        );
      }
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

    // Multi-product handling: new uploader sends `products` JSON array (up to 3). Fallback to legacy single fields.
    let pProducts: Array<Record<string, unknown>> | null = null;
    const rawProducts = formData.get("products");
    if (rawProducts && typeof rawProducts === "string" && rawProducts.trim().length > 0) {
      try {
        const parsed = JSON.parse(rawProducts);
        if (Array.isArray(parsed) && parsed.length > 0) {
          if (parsed.length > 3) {
            return NextResponse.json(
              { error: { code: "VALIDATION_ERROR", message: "At most 3 products per review" } },
              { status: 400 }
            );
          }
          const cleaned: Array<Record<string, unknown>> = [];
          for (const r of parsed.slice(0, 3)) {
            const title = String(r?.title ?? "").trim().slice(0, 120);
            const rawUrl = String(r?.url ?? "").trim().slice(0, 2048);
            const price = String(r?.price ?? "").trim().slice(0, 40);
            const mrp = String(r?.mrp ?? "").trim().slice(0, 40);
            const couponCode = String(r?.couponCode ?? "").trim().slice(0, 40);
            const couponLabel = String(r?.couponLabel ?? "").trim().slice(0, 120);
            const description = String(r?.description ?? "").trim().slice(0, 500);
            const imageUrl = String(r?.imageUrl ?? "").trim().slice(0, 2048);
            const realImageUrl = String(r?.realImageUrl ?? "").trim().slice(0, 2048);
            const gFor = String(r?.goodFor ?? "").trim().slice(0, 120);
            const sIf = String(r?.skipIf ?? "").trim().slice(0, 120);
            const variant = String(r?.variant ?? "").trim().slice(0, 80);
            const quantity = String(r?.quantity ?? "").trim().slice(0, 40);
            if (!title || !rawUrl) continue;
            const cleanUrl = sanitizeProductUrl(rawUrl);
            if (!cleanUrl || !isAllowedProductUrl(cleanUrl)) {
              return NextResponse.json(
                { error: { code: "VALIDATION_ERROR", message: `Product link not allowed: ${title}` } },
                { status: 400 }
              );
            }
            const PRICE_RE = /^[0-9]+(\.[0-9]{1,2})?$/;
            if (!price || !PRICE_RE.test(price)) {
              return NextResponse.json(
                { error: { code: "VALIDATION_ERROR", message: `Product selling price is required and must be valid: ${title}` } },
                { status: 400 }
              );
            }
            if (mrp && !PRICE_RE.test(mrp)) {
              return NextResponse.json(
                { error: { code: "VALIDATION_ERROR", message: `Product MRP not valid: ${title}` } },
                { status: 400 }
              );
            }
            if (mrp && Number.parseFloat(mrp) < Number.parseFloat(price)) {
              return NextResponse.json(
                { error: { code: "VALIDATION_ERROR", message: `MRP cannot be lower than selling price: ${title}` } },
                { status: 400 }
              );
            }
            for (const img of [imageUrl, realImageUrl]) {
              if (img && !isHttpsUrl(img)) {
                return NextResponse.json(
                  { error: { code: "VALIDATION_ERROR", message: `Product image link must be secure (https): ${title}` } },
                  { status: 400 }
                );
              }
            }
            cleaned.push({
              title,
              url: cleanUrl,
              price,
              mrp: mrp || null,
              couponCode: couponCode || null,
              couponLabel: couponLabel || null,
              description: description || null,
              imageUrl: imageUrl || null,
              realImageUrl: realImageUrl || null,
              goodFor: gFor || null,
              skipIf: sIf || null,
              variant: variant || null,
              quantity: quantity || null,
              storeName: parseStore(cleanUrl)?.name ?? null,
              isAffiliate: detectAffiliate(rawUrl),
              urlChecked: isKnownMarketplace(cleanUrl),
            });
          }
          if (cleaned.length === 0) {
            return NextResponse.json(
              { error: { code: "VALIDATION_ERROR", message: "Every review needs at least one valid product" } },
              { status: 400 }
            );
          }
          pProducts = cleaned;
        }
      } catch {
        return NextResponse.json(
          { error: { code: "VALIDATION_ERROR", message: "Products data is not valid" } },
          { status: 400 }
        );
      }
    }

    // Legacy single-product fallback validation
    let legacyTitle = "";
    let legacyUrl = "";
    let legacyPrice = "";
    let legacyCleanUrl = "";
    if (!pProducts) {
      legacyTitle = String(formData.get("productTitle") ?? "").trim().slice(0, 120);
      legacyUrl = String(formData.get("productUrl") ?? "").trim().slice(0, 2048);
      legacyPrice = String(formData.get("productPrice") ?? "").trim().slice(0, 40);
      if (!legacyTitle || !legacyUrl) {
        return NextResponse.json(
          { error: { code: "VALIDATION_ERROR", message: "Every review needs a linked product" } },
          { status: 400 }
        );
      }
      legacyCleanUrl = legacyUrl ? sanitizeProductUrl(legacyUrl) : "";
      if (legacyCleanUrl && !isAllowedProductUrl(legacyCleanUrl)) {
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
      if (legacyPrice && !/^[0-9]+(\.[0-9]{1,2})?$/.test(legacyPrice)) {
        return NextResponse.json(
          { error: { code: "VALIDATION_ERROR", message: "Product price is not valid" } },
          { status: 400 }
        );
      }
    }

    const urls = streamUrls(guid);

    let thumbnailUrl: string | null = null;
    let coverPath: string | null = null;
    let coverFingerprint: string | null = null;
    if (cover && cover.size > 0) {
      if (cover.size > MAX_COVER_BYTES) {
        return NextResponse.json(
          { error: { code: "VALIDATION_ERROR", message: "Cover image must be smaller than 5 MB" } },
          { status: 400 }
        );
      }
      try {
        const coverBytes = await cover.arrayBuffer();
        const signatureExt = detectImageType(coverBytes);
        if (!signatureExt) {
          return NextResponse.json(
            { error: { code: "VALIDATION_ERROR", message: "Cover image content is not a valid image" } },
            { status: 400 }
          );
        }
        const contentType = mimeForImageExt(signatureExt)!;
        coverPath = `covers/${guid}.${signatureExt}`;
        thumbnailUrl = await uploadStorageFile(coverPath, cover, contentType);
        coverFingerprint = createHash("sha256").update(Buffer.from(coverBytes)).digest("hex");
      } catch {
        thumbnailUrl = null;
      }
    }

    const urlCheckedLegacy = String(formData.get("urlChecked") ?? "").trim() === "true";
    const legacyImageUrl = pProducts ? null : (String(formData.get("productImage") ?? "").trim().slice(0, 2048) || null);
    const legacyRealImageUrl = pProducts ? null : (String(formData.get("productRealImage") ?? "").trim().slice(0, 2048) || null);

    // Caption track (optional WebVTT) → Bunny Storage → captionUrl on the video row.
    let captionUrl: string | null = null;
    let captionPath: string | null = null;
    const captions = formData.get("captions") as File | null;
    if (captions && captions.size > 0) {
      if (captions.size > MAX_CAPTION_BYTES) {
        if (coverPath) await deleteStorageFile(coverPath).catch(() => undefined);
        return NextResponse.json(
          { error: { code: "VALIDATION_ERROR", message: "Caption file must be smaller than 256 KB" } },
          { status: 400 }
        );
      }
      try {
        const text = await captions.text();
        const normalized = text.replace(/^\uFEFF/, "").replace(/\r\n/g, "\n").replace(/\r/g, "\n");
        const looksLikeVtt = /^\s*WEBVTT/i.test(normalized) && /-->/.test(normalized);
        if (!looksLikeVtt) throw new Error("not vtt");
        const clean = `captions/${guid}.vtt`;
        captionPath = clean;
        captionUrl = await uploadStorageFile(clean, new File([normalized], `${guid}.vtt`, { type: "text/vtt" }), "text/vtt");
      } catch {
        if (coverPath) await deleteStorageFile(coverPath).catch(() => undefined);
        if (captionPath) await deleteStorageFile(captionPath).catch(() => undefined);
        return NextResponse.json(
          { error: { code: "VALIDATION_ERROR", message: "Caption file must be a valid .vtt with timed cues" } },
          { status: 400 }
        );
      }
    }

    for (const img of [legacyImageUrl, legacyRealImageUrl]) {
      if (img && !isHttpsUrl(img)) {
        if (coverPath) await deleteStorageFile(coverPath).catch(() => undefined);
        if (captionPath) await deleteStorageFile(captionPath).catch(() => undefined);
        return NextResponse.json(
          { error: { code: "VALIDATION_ERROR", message: "Product image link must be secure (https)" } },
          { status: 400 }
        );
      }
    }
    const { data, error } = await supabase.rpc("publish_video", {
      p_guid: guid,
      p_title: caption,
      p_description: caption,
      p_video_url: urls.hls,
      p_thumbnail_url: thumbnailUrl ?? urls.thumbnail,
      p_category_slug: categorySlug,
      // legacy single-product params (ignored when p_products supplied)
      p_product_title: pProducts ? undefined : legacyTitle || undefined,
      p_product_url: pProducts ? undefined : legacyCleanUrl || undefined,
      p_product_price: pProducts ? undefined : legacyPrice || undefined,
      p_product_description: pProducts ? undefined : ((formData.get("productDescription") as string) ?? undefined),
      p_product_image_url: legacyImageUrl ?? undefined,
      p_product_real_image_url: legacyRealImageUrl ?? undefined,
      p_is_affiliate: pProducts ? false : detectAffiliate(String(formData.get("productUrl") ?? "") ?? ""),
      p_disclosure: effectiveDisclosure || undefined,
      p_good_for: pProducts ? undefined : goodFor || undefined,
      p_skip_if: pProducts ? undefined : skipIf || undefined,
      p_store_name: pProducts ? undefined : (legacyCleanUrl ? (parseStore(legacyCleanUrl)?.name ?? undefined) : undefined),
      p_url_checked: pProducts ? false : (urlCheckedLegacy && isKnownMarketplace(legacyCleanUrl || "https://x.invalid/")),
      p_content_type: effectiveContentType,
      p_skin_types: skinTypes,
      p_concerns: concerns,
      p_price_band: effectivePriceBand ?? undefined,
      p_products: (pProducts ?? undefined) as unknown as Json | undefined,
      p_audience: audience,
      p_caption_url: captionUrl ?? undefined,
      p_hashtags: pHashtags.length > 0 ? pHashtags : undefined,
    });

    if (error) {
      const msg = error.message;
      if (coverPath) await deleteStorageFile(coverPath).catch(() => undefined);
      if (captionPath) await deleteStorageFile(captionPath).catch(() => undefined);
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

    const publishedVideo = data as { id?: unknown } | null;
    const publishedVideoId = typeof publishedVideo?.id === "string" ? publishedVideo.id : undefined;

    if (publishedVideoId && coverFingerprint) {
      try {
        await createAdminClient()
          .from("Video")
          .update({ coverFingerprint })
          .eq("id", publishedVideoId);
      } catch (fingerprintError) {
        console.error("[publish] cover fingerprint write failed", fingerprintError);
      }
    }

    if (publishedVideoId) {
      try {
        await applyInitialRiskAssessment({
          videoId: publishedVideoId,
          creatorId: user.id,
          title: caption,
          hashtags: pHashtags,
        });
      } catch (riskError) {
        // Never block a publish on a scoring failure: the row stays PENDING and
        // an unranked video simply sorts last in the review queue.
        console.error("[publish] risk assessment failed", riskError);
      }

      try {
        const { data: pub } = await createAdminClient().rpc("try_auto_publish", {
          p_video_id: publishedVideoId,
        });
        const autoPublish = pub as { reason?: unknown } | null;
        const reason = autoPublish?.reason;
        // NOT_TRANSCODED and AUTO_PUBLISH_OFF are the normal answer on this
        // path (the webhook flips the video later), so logging them would fire
        // on every single upload.
        if (
          typeof reason === "string" &&
          reason !== "NOT_TRANSCODED" &&
          reason !== "AUTO_PUBLISH_OFF"
        ) {
          console.warn("[publish] auto publish skipped:", reason);
        }
      } catch (autoPublishError) {
        console.error("[publish] auto publish failed", autoPublishError);
      }
    }

    if (
      (effectiveDisclosure === "PAID_PARTNERSHIP" || effectiveDisclosure === "AFFILIATE") &&
      publishedVideoId
    ) {
      try {
        await recordCommercialDisclosure(supabase, {
          videoId: publishedVideoId,
          disclosureType: effectiveDisclosure,
        });
      } catch (disclosureError) {
        console.error("[publish] disclosure record failed", disclosureError);
      }
    }

    if (pHashtags.length > 0 && publishedVideoId) {
      try {
        await supabase.rpc("assign_tags_to_video", {
          p_video_id: publishedVideoId,
          p_tags: pHashtags,
        });
      } catch (tagErr: unknown) {
        console.error("[publish] hashtag assignment failed:", (tagErr as Error).message);
      }
    }

    return NextResponse.json(
      {
        data: {
          id: publishedVideoId,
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
