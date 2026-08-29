"use client";
import { Camera, Loader2 } from "lucide-react";
import type { LinkCheckResult } from "../types";

export function ProductFormFields({
  title,
  setTitle,
  url,
  setUrl,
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
}: {
  title: string;
  setTitle: (v: string) => void;
  url: string;
  setUrl: (v: string) => void;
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
}) {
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
          placeholder="e.g. CeraVe Cleanser — Hydrating"
          autoComplete="off"
          aria-label="Product name"
          className="up-input"
        />
      </div>

      <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: 10 }}>
        <div className="up-field">
          <label className="up-label">Price shown *</label>
          <div className="up-priceRow">
            <span className="up-pricePrefix">₹</span>
            <input
              type="text"
              value={price}
              onChange={(e) => setPrice(e.target.value)}
              placeholder="999"
              autoComplete="off"
              inputMode="decimal"
              aria-label="Price"
              className="up-input"
              style={{ flex: 1 }}
            />
          </div>
        </div>
        <div className="up-field">
          <label className="up-label">Quantity / Size</label>
          <input
            type="text"
            value={quantity}
            onChange={(e) => setQuantity(e.target.value)}
            placeholder="e.g. 50ml, 100g"
            autoComplete="off"
            aria-label="Quantity"
            className="up-input"
          />
        </div>
      </div>

      <div className="up-field">
        <label className="up-label">Variant · Shade / Color / Finish</label>
        <input
          type="text"
          value={variant}
          onChange={(e) => setVariant(e.target.value)}
          placeholder="e.g. Shade 205 Rose, Matte finish, Pack of 2"
          autoComplete="off"
          aria-label="Variant"
          className="up-input"
        />
        <p className="up-section-hint" style={{ margin: "4px 0 0" }}>Shows in compare so viewers see difference between your 2-3 products.</p>
      </div>

      <div className="up-field">
        <label className="up-label">Photos *</label>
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
                  <Camera size={18} strokeWidth={1.75} style={{ color: "var(--up-ink-3)" }} />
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

      <div className="up-field">
        <label className="up-label">Good for *</label>
        <input
          type="text"
          value={goodFor}
          onChange={(e) => setGoodFor(e.target.value)}
          placeholder="Good for… e.g. oily skin, daily use"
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
          placeholder="Skip if… e.g. sensitive skin, needs matte"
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
          placeholder="Describe the product (optional) — ingredients, texture, how it performed"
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
