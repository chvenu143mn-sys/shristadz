"use client";
import { ImagePlus, Loader2, Ticket } from "lucide-react";
import type { LinkCheckResult } from "../types";
import { discountPercent, parsePriceInput } from "../hooks/pricing";

const CATEGORY_EXAMPLES: Record<string, { name: string; goodFor: string; skipIf: string; variant: string; quantity: string }> = {
  beauty: {
    name: "Foaming face wash — 150ml",
    goodFor: "oily skin, daily use",
    skipIf: "very dry skin, fragrance allergy",
    variant: "Shade 205, Matte finish",
    quantity: "50ml, 100g",
  },
  fashion: {
    name: "Oversized cotton shirt — M",
    goodFor: "summer wear, relaxed fit",
    skipIf: "formal occasions, slim fit preference",
    variant: "Black, Size M",
    quantity: "1 piece, Pack of 2",
  },
  fitness: {
    name: "Resistance band set — level 2",
    goodFor: "home workouts, beginners",
    skipIf: "heavy lifting, advanced lifters",
    variant: "Green, Medium resistance",
    quantity: "5 bands, 1.5kg",
  },
  food: {
    name: "Cold-pressed groundnut oil — 1L",
    goodFor: "daily cooking, high-heat frying",
    skipIf: "nut allergies",
    variant: "500ml, Glass bottle",
    quantity: "1L, 5L can",
  },
  home: {
    name: "Storage organizer — 3 tier",
    goodFor: "small kitchens, closets",
    skipIf: "large appliances",
    variant: "White, Metal frame",
    quantity: "3 tier, 60cm",
  },
  tech: {
    name: "USB-C fast charging cable — 1m",
    goodFor: "fast charging, travel",
    skipIf: "older micro-USB devices",
    variant: "Braided, 100W",
    quantity: "1m, 2m",
  },
  travel: {
    name: "Cabin-size hard trolley — 55cm",
    goodFor: "short trips, airline cabin size",
    skipIf: "long trips needing 30kg+",
    variant: "Teal, Hard shell",
    quantity: "55cm, 36L",
  },
};

const NEUTRAL_EXAMPLE = {
  name: "Product name as shown on the store listing",
  goodFor: "who this works well for",
  skipIf: "who should skip this",
  variant: "color, size, finish, pack",
  quantity: "size, count, weight",
};

function guidanceFor(categorySlug: string | null) {
  if (!categorySlug) return NEUTRAL_EXAMPLE;
  return CATEGORY_EXAMPLES[categorySlug] ?? NEUTRAL_EXAMPLE;
}

export function ProductFormFields({
  title,
  setTitle,
  url,
  setUrl,
  mrp,
  setMrp,
  price,
  setPrice,
  quantity,
  setQuantity,
  variant,
  setVariant,
  imageUrl,
  setImageUrl,
  realImageUrl,
  setRealImageUrl,
  couponCode,
  setCouponCode,
  couponLabel,
  setCouponLabel,
  goodFor,
  setGoodFor,
  skipIf,
  setSkipIf,
  description,
  setDescription,
  check,
  setCheck,
  checking,
  checkUrl,
  imageUploading,
  imageError,
  photoTarget,
  setPhotoTarget,
  imageInputRef,
  categorySlug,
}: {
  title: string;
  setTitle: (v: string) => void;
  url: string;
  setUrl: (v: string) => void;
  mrp: string;
  setMrp: (v: string) => void;
  price: string;
  setPrice: (v: string) => void;
  quantity: string;
  setQuantity: (v: string) => void;
  variant: string;
  setVariant: (v: string) => void;
  imageUrl: string;
  setImageUrl: (v: string) => void;
  realImageUrl: string;
  setRealImageUrl: (v: string) => void;
  couponCode: string;
  setCouponCode: (v: string) => void;
  couponLabel: string;
  setCouponLabel: (v: string) => void;
  goodFor: string;
  setGoodFor: (v: string) => void;
  skipIf: string;
  setSkipIf: (v: string) => void;
  description: string;
  setDescription: (v: string) => void;
  check: LinkCheckResult | null;
  setCheck: (v: LinkCheckResult | null) => void;
  checking: boolean;
  checkUrl: () => void;
  imageUploading: boolean;
  imageError: string | null;
  photoTarget: "store" | "real";
  setPhotoTarget: (v: "store" | "real") => void;
  imageInputRef: React.RefObject<HTMLInputElement | null>;
  categorySlug: string | null;
}) {
  const g = guidanceFor(categorySlug);
  const mrpNum = parsePriceInput(mrp);
  const priceNum = parsePriceInput(price);
  const discount = discountPercent(mrp, price);
  const mrpError =
    mrp.trim() !== "" && mrpNum == null
      ? "MRP must be a valid amount"
      : mrpNum != null && priceNum != null && priceNum > mrpNum
        ? "Selling price cannot be higher than MRP"
        : null;
  const priceError = price.trim() !== "" && priceNum == null ? "Selling price must be a valid amount" : null;

  return (
    <>
      <div className="up-field">
        <label className="up-label">Product URL *</label>
        <div className="up-urlRow">
          <input
            type="url"
            value={url}
            onChange={(e) => {
              setUrl(e.target.value);
              if (check) setCheck(null);
            }}
            placeholder="https://store-link"
            autoComplete="url"
            aria-label="Product URL"
            className="up-input up-urlInput"
            style={{ flex: 1, minWidth: 0 }}
          />
          <button
            type="button"
            onClick={checkUrl}
            disabled={!url.trim() || checking}
            className="up-btn up-btn--secondary"
            style={{ flex: "none", height: 44, minHeight: 44 }}
          >
            {checking && <Loader2 size={14} strokeWidth={1.75} className="animate-spin" style={{ animation: "spin 0.9s linear infinite" }} />}
            Check link
          </button>
        </div>
      </div>

      {check && (
        <div className={check.ok ? "up-checkCard" : "up-checkCard up-checkCard--error"} role="status">
          {check.ok ? (
            <>
              <p className="up-checkTitle">
                {check.store?.name ?? "Approved store"}
                {check.store ? ` · ${check.store.domain}` : ""}
              </p>
              <p className="up-checkSub">
                Link checked
                {check.checkedAt ? new Date(check.checkedAt).toLocaleDateString("en-IN", { day: "numeric", month: "short" }) : ""} — this store is on the approved list.
              </p>
            </>
          ) : (
            <p className="up-checkTitle" style={{ color: "#E5484D" }}>{check.message}</p>
          )}
        </div>
      )}
      {!check && <p className="up-section-hint" style={{ margin: 0 }}>Only approved marketplaces (Amazon, Flipkart, Nykaa, Myntra…) are allowed.</p>}

      <div className="up-field">
        <label className="up-label">Product name *</label>
        <input
          type="text"
          value={title}
          onChange={(e) => setTitle(e.target.value)}
          placeholder={`e.g. ${g.name}`}
          autoComplete="off"
          aria-label="Product name"
          className="up-input"
        />
      </div>

      <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: 10 }}>
        <div className="up-field">
          <label className="up-label">MRP *</label>
          <div className="up-priceRow">
            <span className="up-pricePrefix">₹</span>
            <input
              type="text"
              value={mrp}
              onChange={(e) => setMrp(e.target.value)}
              placeholder="1999"
              autoComplete="off"
              inputMode="decimal"
              aria-label="MRP"
              className="up-input"
              style={{ flex: 1 }}
            />
          </div>
          {mrpError && <p className="up-error" style={{ textAlign: "left", marginTop: 6 }}>{mrpError}</p>}
        </div>
        <div className="up-field">
          <label className="up-label">Selling price *</label>
          <div className="up-priceRow">
            <span className="up-pricePrefix">₹</span>
            <input
              type="text"
              value={price}
              onChange={(e) => setPrice(e.target.value)}
              placeholder="1299"
              autoComplete="off"
              inputMode="decimal"
              aria-label="Selling price"
              className="up-input"
              style={{ flex: 1 }}
            />
          </div>
          {priceError && <p className="up-error" style={{ textAlign: "left", marginTop: 6 }}>{priceError}</p>}
        </div>
      </div>
      <p className="up-section-hint" style={{ margin: 0 }} aria-live="polite">
        {discount != null ? `${discount}% OFF — shown to viewers automatically` : "Discount is calculated automatically from MRP and selling price."}
      </p>

      <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: 10 }}>
        <div className="up-field">
          <label className="up-label">Quantity / Size</label>
          <input
            type="text"
            value={quantity}
            onChange={(e) => setQuantity(e.target.value)}
            placeholder={`e.g. ${g.quantity}`}
            autoComplete="off"
            aria-label="Quantity"
            className="up-input"
          />
        </div>
        <div className="up-field">
          <label className="up-label">Variant · Shade / Color / Finish</label>
          <input
            type="text"
            value={variant}
            onChange={(e) => setVariant(e.target.value)}
            placeholder={`e.g. ${g.variant}`}
            autoComplete="off"
            aria-label="Variant"
            className="up-input"
          />
        </div>
      </div>
      <p className="up-section-hint" style={{ margin: 0 }}>Shows in compare so viewers see the difference between your products.</p>

      <div className="up-field">
        <label className="up-label">Photos *</label>
        <p className="up-section-hint" style={{ margin: "0 0 8px" }}>
          Official catalogue photo comes from the store listing. Your photo proves the product you actually reviewed.
        </p>
        <div className="up-photoGrid">
          {(
            [
              { key: "store" as const, value: imageUrl, title: "Store image", desc: "Official catalogue photo", required: false },
              { key: "real" as const, value: realImageUrl, title: "Your photo", desc: "The real product you reviewed", required: true },
            ] as const
          ).map((t) => (
            <div key={t.key}>
              <button
                type="button"
                onClick={() => {
                  setPhotoTarget(t.key);
                  imageInputRef.current?.click();
                }}
                disabled={imageUploading}
                aria-label={t.value ? `Change ${t.title}` : `Add ${t.title}`}
                className={t.value ? "up-photoBox" : "up-photoBox up-photoBox--dashed"}
              >
                {t.value ? (
                  // eslint-disable-next-line @next/next/no-img-element
                  <img src={t.value} alt="" />
                ) : (
                  <span className="up-photoAdd">
                    <ImagePlus size={32} strokeWidth={1.5} aria-hidden />
                    <span>Add photo</span>
                  </span>
                )}
                {imageUploading && photoTarget === t.key && (
                  <span className="up-photoOverlay">
                    <Loader2 size={18} strokeWidth={1.75} className="animate-spin" style={{ color: "#fff", animation: "spin 0.9s linear infinite" }} />
                  </span>
                )}
              </button>
              <div className="up-photoMeta">
                <p className="up-photoTitle">
                  {t.title}
                  {t.required && <span style={{ marginLeft: 6, fontWeight: 500, color: "#E5484D" }}>Required</span>}
                </p>
                <p className="up-photoDesc">{t.desc}</p>
                {t.value && (
                  <button type="button" onClick={() => (t.key === "store" ? setImageUrl("") : setRealImageUrl(""))} className="up-photoRemove">
                    Remove
                  </button>
                )}
              </div>
            </div>
          ))}
        </div>
        {imageError && <p className="up-error" style={{ textAlign: "left", marginTop: 8 }}>{imageError}</p>}
      </div>

      <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: 10 }}>
        <div className="up-field">
          <label className="up-label">
            <span style={{ display: "inline-flex", alignItems: "center", gap: 5 }}>
              <Ticket size={13} strokeWidth={1.75} aria-hidden />
              Coupon code
            </span>
          </label>
          <input
            type="text"
            value={couponCode}
            onChange={(e) => setCouponCode(e.target.value.toUpperCase())}
            placeholder="e.g. SAVE200"
            maxLength={40}
            autoComplete="off"
            aria-label="Coupon code"
            className="up-input"
          />
        </div>
        <div className="up-field">
          <label className="up-label">Coupon offer</label>
          <input
            type="text"
            value={couponLabel}
            onChange={(e) => setCouponLabel(e.target.value)}
            placeholder="e.g. Extra ₹200 off with this code"
            maxLength={120}
            autoComplete="off"
            aria-label="Coupon offer"
            className="up-input"
          />
        </div>
      </div>
      <p className="up-section-hint" style={{ margin: 0 }}>Optional — only add a coupon that actually works at checkout.</p>

      <div className="up-field">
        <label className="up-label">Good for *</label>
        <input
          type="text"
          value={goodFor}
          onChange={(e) => setGoodFor(e.target.value)}
          placeholder={`Good for… e.g. ${g.goodFor}`}
          maxLength={120}
          autoComplete="off"
          aria-label="Good for"
          className="up-input"
        />
      </div>
      <div className="up-field">
        <label className="up-label">Skip if *</label>
        <input
          type="text"
          value={skipIf}
          onChange={(e) => setSkipIf(e.target.value)}
          placeholder={`Skip if… e.g. ${g.skipIf}`}
          maxLength={120}
          autoComplete="off"
          aria-label="Skip if"
          className="up-input"
        />
      </div>
      <p className="up-section-hint" style={{ margin: 0 }}>Per-product verdict — compare shows this side-by-side. Both required for useful compare.</p>

      <div className="up-field">
        <label className="up-label">Description</label>
        <textarea
          value={description}
          onChange={(e) => setDescription(e.target.value)}
          placeholder="Describe the product (optional) — what it is, how it performed"
          maxLength={500}
          rows={3}
          autoComplete="off"
          aria-label="Product description"
          className="up-textarea"
        />
        <div className="up-counter">{description.length}/500</div>
      </div>
    </>
  );
}
