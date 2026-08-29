"use client";
import { useRef, useState } from "react";
import {
  ChevronLeft,
  X,
  Camera,
  Loader2,
  Trash2,
} from "lucide-react";
import type { ProductData, LinkCheckResult } from "../types";

export function ProductSheet({
  open,
  onClose,
  initial,
  isEdit,
  onSave,
  onRemove,
}: {
  open: boolean;
  onClose: () => void;
  initial: ProductData | null;
  isEdit: boolean;
  onSave: (p: ProductData) => void;
  onRemove: () => void;
}) {
  const [title, setTitle] = useState(initial?.title ?? "");
  const [url, setUrl] = useState(initial?.url ?? "");
  const [price, setPrice] = useState(initial?.price ?? "");
  const [imageUrl, setImageUrl] = useState(initial?.imageUrl ?? "");
  const [realImageUrl, setRealImageUrl] = useState(initial?.realImageUrl ?? "");
  const [description, setDescription] = useState(initial?.description ?? "");
  const [goodFor, setGoodFor] = useState(initial?.goodFor ?? "");
  const [skipIf, setSkipIf] = useState(initial?.skipIf ?? "");
  const [variant, setVariant] = useState(initial?.variant ?? "");
  const [quantity, setQuantity] = useState(initial?.quantity ?? "");
  const [check, setCheck] = useState<LinkCheckResult | null>(null);
  const [checking, setChecking] = useState(false);
  const [imageUploading, setImageUploading] = useState(false);
  const [photoTarget, setPhotoTarget] = useState<"store" | "real">("store");
  const [imageError, setImageError] = useState<string | null>(null);
  const imageInputRef = useRef<HTMLInputElement>(null);
  const [prevOpen, setPrevOpen] = useState(false);

  if (open && !prevOpen) {
    setPrevOpen(true);
    setTitle(initial?.title ?? "");
    setUrl(initial?.url ?? "");
    setPrice(initial?.price ?? "");
    setImageUrl(initial?.imageUrl ?? "");
    setRealImageUrl(initial?.realImageUrl ?? "");
    setDescription(initial?.description ?? "");
    setGoodFor(initial?.goodFor ?? "");
    setSkipIf(initial?.skipIf ?? "");
    setVariant(initial?.variant ?? "");
    setQuantity(initial?.quantity ?? "");
    setCheck(null);
    setChecking(false);
    setImageUploading(false);
    setImageError(null);
  } else if (!open && prevOpen) {
    setPrevOpen(false);
  }

  const checkUrl = async () => {
    if (!url.trim() || checking) return;
    setChecking(true);
    try {
      const res = await fetch(`/api/products/check-url?url=${encodeURIComponent(url.trim())}`);
      const json = await res.json().catch(() => ({}));
      setCheck(json?.data ?? { ok: false, message: "Link could not be read." });
    } catch {
      setCheck({ ok: false, message: "Link could not be read. Try again." });
    } finally {
      setChecking(false);
    }
  };

  const urlChangedSinceCheck = check != null && check.url !== url.trim();

  const uploadImage = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = "";
    if (!file) return;
    setImageUploading(true);
    setImageError(null);
    try {
      const fd = new FormData();
      fd.set("file", file);
      const res = await fetch("/api/products/upload-image", { method: "POST", body: fd });
      const json = await res.json().catch(() => ({}));
      if (!res.ok) {
        const msg = typeof json?.error === "string" ? json.error : (json?.error?.message ?? `Upload failed (${res.status})`);
        setImageError(msg);
        return;
      }
      if (photoTarget === "store") setImageUrl(json.url);
      else setRealImageUrl(json.url);
    } catch {
      setImageError("Upload failed - please try again");
    } finally {
      setImageUploading(false);
    }
  };

  const saveDisabled = !title.trim() || !check?.ok || urlChangedSinceCheck || !realImageUrl.trim() || imageUploading || checking || !goodFor.trim() || !skipIf.trim();

  if (!open) return null;

  return (
    <div className="up-sheetOverlay" role="dialog" aria-modal="true" onClick={onClose}>
      <div className="up-sheetPanel" onClick={(e) => e.stopPropagation()}>
        <div className="up-sheetHeader">
          <button type="button" onClick={onClose} aria-label="Close" className="up-backbtn">
            <ChevronLeft size={18} strokeWidth={1.75} />
          </button>
          <span className="up-sheetTitle">{isEdit ? "Edit product" : "Link product"}</span>
          <button type="button" onClick={onClose} aria-label="Close" className="up-backbtn">
            <X size={18} strokeWidth={1.75} />
          </button>
        </div>
        <div className="up-sheetBody">
          <input
            ref={imageInputRef}
            type="file"
            accept="image/jpeg,image/png,image/webp"
            style={{ display: "none" }}
            onChange={uploadImage}
            aria-label="Product photo"
          />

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

          <button
            type="button"
            disabled={saveDisabled}
            onClick={() => {
              if (!check?.ok) return;
              onSave({
                title: title.trim(),
                url: check.url ?? url.trim(),
                price: price.trim(),
                imageUrl: imageUrl.trim() || undefined,
                realImageUrl: realImageUrl.trim() || undefined,
                description: description.trim() || undefined,
                goodFor: goodFor.trim() || undefined,
                skipIf: skipIf.trim() || undefined,
                variant: variant.trim() || undefined,
                quantity: quantity.trim() || undefined,
                storeName: check.store?.name ?? undefined,
              });
            }}
            className="up-btn up-btn--primary up-btn--full"
          >
            {isEdit ? "Save Changes" : "Add Product"}
          </button>

          {isEdit && (
            <button type="button" onClick={onRemove} className="up-btn up-btn--ghost up-btn--full" style={{ color: "#E5484D" }}>
              <Trash2 size={16} strokeWidth={1.75} />
              Remove product
            </button>
          )}
        </div>
      </div>
    </div>
  );
}
