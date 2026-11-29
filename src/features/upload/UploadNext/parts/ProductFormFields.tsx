"use client";
import { ImagePlus, Loader2, Ticket } from "lucide-react";
import { destinationDomain } from "@/lib/product-url";
import type { LinkCheckResult } from "../types";
import { discountPercent, parsePriceInput } from "../hooks/pricing";
import { colors } from "@/design-system";

const CATEGORY_EXAMPLES: Record<string, { name: string; goodFor: string; skipIf: string; variant: string; quantity: string }> = {
  beauty: { name: "Foaming face wash  -  150ml", goodFor: "oily skin, daily use", skipIf: "very dry skin, fragrance allergy", variant: "Shade 205, Matte finish", quantity: "50ml, 100g" },
  fashion: { name: "Oversized cotton shirt  -  M", goodFor: "summer wear, relaxed fit", skipIf: "formal occasions, slim fit preference", variant: "Black, Size M", quantity: "1 piece, Pack of 2" },
  fitness: { name: "Resistance band set  -  level 2", goodFor: "home workouts, beginners", skipIf: "heavy lifting, advanced lifters", variant: "Green, Medium resistance", quantity: "5 bands, 1.5kg" },
  food: { name: "Cold-pressed groundnut oil  -  1L", goodFor: "daily cooking, high-heat frying", skipIf: "nut allergies", variant: "500ml, Glass bottle", quantity: "1L, 5L can" },
  home: { name: "Storage organizer  -  3 tier", goodFor: "small kitchens, closets", skipIf: "large appliances", variant: "White, Metal frame", quantity: "3 tier, 60cm" },
  tech: { name: "USB-C fast charging cable  -  1m", goodFor: "fast charging, travel", skipIf: "older micro-USB devices", variant: "Braided, 100W", quantity: "1m, 2m" },
  travel: { name: "Cabin-size hard trolley  -  55cm", goodFor: "short trips, airline cabin size", skipIf: "long trips needing 30kg+", variant: "Teal, Hard shell", quantity: "55cm, 36L" },
};
const NEUTRAL_EXAMPLE = { name: "Product name as shown on the store listing", goodFor: "who this works well for", skipIf: "who should skip this", variant: "color, size, finish, pack", quantity: "size, count, weight" };
function guidanceFor(categorySlug: string | null) {
  if (!categorySlug) return NEUTRAL_EXAMPLE;
  return CATEGORY_EXAMPLES[categorySlug] ?? NEUTRAL_EXAMPLE;
}

export function ProductFormFields({
  title, setTitle, url, setUrl, mrp, setMrp, price, setPrice, quantity, setQuantity, variant, setVariant, imageUrl, setImageUrl, realImageUrl, setRealImageUrl, couponCode, setCouponCode, couponLabel, setCouponLabel, goodFor, setGoodFor, skipIf, setSkipIf, description, setDescription, check, setCheck, checking, checkUrl, imageUploading, imageError, photoTarget, setPhotoTarget, imageInputRef, categorySlug,
}: {
  title: string; setTitle: (v: string) => void; url: string; setUrl: (v: string) => void; mrp: string; setMrp: (v: string) => void; price: string; setPrice: (v: string) => void; quantity: string; setQuantity: (v: string) => void; variant: string; setVariant: (v: string) => void; imageUrl: string; setImageUrl: (v: string) => void; realImageUrl: string; setRealImageUrl: (v: string) => void; couponCode: string; setCouponCode: (v: string) => void; couponLabel: string; setCouponLabel: (v: string) => void; goodFor: string; setGoodFor: (v: string) => void; skipIf: string; setSkipIf: (v: string) => void; description: string; setDescription: (v: string) => void; check: LinkCheckResult | null; setCheck: (v: LinkCheckResult | null) => void; checking: boolean; checkUrl: () => void; imageUploading: boolean; imageError: string | null; photoTarget: "store" | "real"; setPhotoTarget: (v: "store" | "real") => void; imageInputRef: React.RefObject<HTMLInputElement | null>; categorySlug: string | null;
}) {
  const g = guidanceFor(categorySlug);
  const mrpNum = parsePriceInput(mrp);
  const priceNum = parsePriceInput(price);
  const discount = discountPercent(mrp, price);
  const mrpError = mrp.trim() !== "" && mrpNum == null ? "MRP must be a valid amount" : mrpNum != null && priceNum != null && priceNum > mrpNum ? "Selling price cannot be higher than MRP" : null;
  const priceError = price.trim() !== "" && priceNum == null ? "Selling price must be a valid amount" : null;

  return (
    <>
      <div className="up-field">
        <label className="up-label" htmlFor="up-product-url">Product URL *</label>
        <div className="up-urlRow">
          <input id="up-product-url" type="url" value={url} onChange={(e) => { setUrl(e.target.value); if (check) setCheck(null); }} placeholder="https://store-link" autoComplete="url" aria-label="Product URL" className="up-input up-urlInput" style={{ flex: 1, minWidth: 0 }} />
          <button type="button" onClick={checkUrl} disabled={!url.trim() || checking} className="up-btn up-btn--secondary" style={{ flex: "none", height: 44, minHeight: 44 }}>
            {checking && <Loader2 size={14} strokeWidth={1.75} className="animate-spin" style={{ animation: "spin 0.9s linear infinite" }} />}
            Check link
          </button>
        </div>
      </div>
      {check && (
        <div className={check.ok ? "up-checkCard" : "up-checkCard up-checkCard--error"} role="status">
          {check.ok ? (
            <>
              <p className="up-checkTitle">{check.store?.name ?? "Approved store"}{check.store ? ` · ${check.store.domain}` : ""}</p>
              <p className="up-checkSub">Link checked{check.checkedAt ? new Date(check.checkedAt).toLocaleDateString("en-IN", { day: "numeric", month: "short" }) : ""}  -  this store is on the approved list.</p>
            </>
          ) : (
            <p className="up-checkTitle" style={{ color: colors.error }}>{check.message}</p>
          )}
        </div>
      )}
      {!check && (
        <p className="up-section-hint" style={{ margin: 0 }}>
          {destinationDomain(url.trim())
            ? `Store: ${destinationDomain(url.trim())}  -  tap Check link to approve.`
            : "Approved stores only."}
        </p>
      )}

      <div className="up-field">
        <label className="up-label" htmlFor="up-product-name">Product name *</label>
        <input id="up-product-name" type="text" value={title} onChange={(e) => setTitle(e.target.value)} placeholder={`e.g. ${g.name}`} autoComplete="off" aria-label="Product name" className="up-input" />
      </div>

      <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: 10 }}>
        <div className="up-field">
          <label className="up-label" htmlFor="up-product-mrp">MRP *</label>
          <div className="up-priceRow">
            <span className="up-pricePrefix">₹</span>
            <input id="up-product-mrp" type="text" value={mrp} onChange={(e) => setMrp(e.target.value)} placeholder="1999" autoComplete="off" inputMode="decimal" aria-label="MRP" className="up-input" style={{ flex: 1 }} />
          </div>
          {mrpError && <p className="up-error" style={{ textAlign: "left", marginTop: 6 }}>{mrpError}</p>}
        </div>
        <div className="up-field">
          <label className="up-label" htmlFor="up-product-price">Selling price *</label>
          <div className="up-priceRow">
            <span className="up-pricePrefix">₹</span>
            <input id="up-product-price" type="text" value={price} onChange={(e) => setPrice(e.target.value)} placeholder="1299" autoComplete="off" inputMode="decimal" aria-label="Selling price" className="up-input" style={{ flex: 1 }} />
          </div>
          {priceError && <p className="up-error" style={{ textAlign: "left", marginTop: 6 }}>{priceError}</p>}
        </div>
      </div>
      <p className="up-section-hint" style={{ margin: 0 }} aria-live="polite">{discount != null ? `${discount}% OFF  -  shown automatically` : "Discount calculated automatically."}</p>

      <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: 10 }}>
        <div className="up-field">
          <label className="up-label">Quantity / Size</label>
          <input type="text" value={quantity} onChange={(e) => setQuantity(e.target.value)} placeholder={`e.g. ${g.quantity}`} autoComplete="off" aria-label="Quantity" className="up-input" />
        </div>
        <div className="up-field">
          <label className="up-label">Variant</label>
          <input type="text" value={variant} onChange={(e) => setVariant(e.target.value)} placeholder={`e.g. ${g.variant}`} autoComplete="off" aria-label="Variant" className="up-input" />
        </div>
      </div>

      <div className="up-field">
        <label className="up-label">Photos *</label>
        <div className="up-photoGrid">
          <div style={{ display: "flex", flexDirection: "column", gap: 6 }}>
            <button type="button" onClick={() => { setPhotoTarget("store"); imageInputRef.current?.click(); }} disabled={imageUploading} aria-label={imageUrl ? "Change store photo" : "Add store photo"} className={imageUrl ? "up-photoBox" : "up-photoBox up-photoBox--dashed"} style={{ position: "relative", minHeight: 140, width: "100%" }}>
              {imageUrl ? (
                // eslint-disable-next-line @next/next/no-img-element
                <img loading="lazy" decoding="async" src={imageUrl} alt="Store photo preview" style={{ position: "absolute", inset: 0, width: "100%", height: "100%", objectFit: "cover", display: "block" }} />
              ) : (
                <span className="up-photoAdd" style={{ position: "absolute", inset: 0, display: "flex", flexDirection: "column", alignItems: "center", justifyContent: "center", gap: 8 }}>
                  <ImagePlus size={32} strokeWidth={1.5} aria-hidden />
                  <span>Add photo</span>
                </span>
              )}
              {imageUploading && photoTarget === "store" && (
                <span className="up-photoOverlay" style={{ position: "absolute", inset: 0, background: "color-mix(in srgb, var(--color-bg) 42%, transparent)", display: "flex", alignItems: "center", justifyContent: "center" }}>
                  <Loader2 size={18} strokeWidth={1.75} className="animate-spin" style={{ color: colors.ink, animation: "spin 0.9s linear infinite" }} />
                </span>
              )}
            </button>
            <div>
              <p className="up-photoTitle">Store image</p>
              <p className="up-photoDesc">Official catalogue photo</p>
              {imageUrl && <button type="button" onClick={() => setImageUrl("")} className="up-photoRemove">Remove</button>}
            </div>
          </div>
          <div style={{ display: "flex", flexDirection: "column", gap: 6 }}>
            <button type="button" onClick={() => { setPhotoTarget("real"); imageInputRef.current?.click(); }} disabled={imageUploading} aria-label={realImageUrl ? "Change your photo" : "Add your photo"} className={realImageUrl ? "up-photoBox" : "up-photoBox up-photoBox--dashed"} style={{ position: "relative", minHeight: 140, width: "100%" }}>
              {realImageUrl ? (
                // eslint-disable-next-line @next/next/no-img-element
                <img loading="lazy" decoding="async" src={realImageUrl} alt="Your photo preview" style={{ position: "absolute", inset: 0, width: "100%", height: "100%", objectFit: "cover", display: "block" }} />
              ) : (
                <span className="up-photoAdd" style={{ position: "absolute", inset: 0, display: "flex", flexDirection: "column", alignItems: "center", justifyContent: "center", gap: 8 }}>
                  <ImagePlus size={32} strokeWidth={1.5} aria-hidden />
                  <span>Add photo</span>
                </span>
              )}
              {imageUploading && photoTarget === "real" && (
                <span className="up-photoOverlay" style={{ position: "absolute", inset: 0, background: "color-mix(in srgb, var(--color-bg) 42%, transparent)", display: "flex", alignItems: "center", justifyContent: "center" }}>
                  <Loader2 size={18} strokeWidth={1.75} className="animate-spin" style={{ color: colors.ink, animation: "spin 0.9s linear infinite" }} />
                </span>
              )}
            </button>
            <div>
              <p className="up-photoTitle">Your photo *</p>
              <p className="up-photoDesc">Photo of the product you reviewed</p>
              {realImageUrl && <button type="button" onClick={() => setRealImageUrl("")} className="up-photoRemove">Remove</button>}
            </div>
          </div>
        </div>
        {imageError && <p className="up-error" style={{ textAlign: "left", marginTop: 8 }}>{imageError}</p>}
      </div>

      <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: 10 }}>
        <div className="up-field">
          <label className="up-label"><span style={{ display: "inline-flex", alignItems: "center", gap: 5 }}><Ticket size={13} strokeWidth={1.75} aria-hidden /> Coupon code</span></label>
          <input type="text" value={couponCode} onChange={(e) => setCouponCode(e.target.value.toUpperCase())} placeholder="e.g. SAVE200" maxLength={40} autoComplete="off" aria-label="Coupon code" className="up-input" />
        </div>
        <div className="up-field">
          <label className="up-label">Coupon offer</label>
          <input type="text" value={couponLabel} onChange={(e) => setCouponLabel(e.target.value)} placeholder="e.g. Extra ₹200 off" maxLength={120} autoComplete="off" aria-label="Coupon offer" className="up-input" />
        </div>
      </div>
      <p className="up-section-hint" style={{ margin: 0 }}>Optional</p>

      <div className="up-field">
        <label className="up-label">Good for *</label>
        <input type="text" value={goodFor} onChange={(e) => setGoodFor(e.target.value)} placeholder={`e.g. ${g.goodFor}`} maxLength={120} autoComplete="off" aria-label="Good for" className="up-input" />
      </div>
      <div className="up-field">
        <label className="up-label">Skip if *</label>
        <input type="text" value={skipIf} onChange={(e) => setSkipIf(e.target.value)} placeholder={`e.g. ${g.skipIf}`} maxLength={120} autoComplete="off" aria-label="Skip if" className="up-input" />
      </div>
      <p className="up-section-hint" style={{ margin: 0 }}>Help viewers decide quickly.</p>

      <div className="up-field">
        <label className="up-label">Description</label>
        <textarea value={description} onChange={(e) => setDescription(e.target.value)} placeholder="What did you think of it?" maxLength={500} rows={3} autoComplete="off" aria-label="Product description" className="up-textarea" />
        <div className="up-counter">{description.length}/500</div>
      </div>
    </>
  );
}
