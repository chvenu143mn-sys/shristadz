"use client";
import { useEffect, useRef, useState } from "react";
import { ChevronLeft, X, Trash2 } from "lucide-react";
import { sanitizeProductUrl } from "@/lib/product-url.shared";
import type { ProductData, LinkCheckResult } from "../types";
import { ProductFormFields } from "./ProductFormFields";
import { parsePriceInput } from "../hooks/pricing";

export function ProductSheet({
  open,
  onClose,
  initial,
  isEdit,
  onSave,
  onRemove,
  categorySlug,
}: {
  open: boolean;
  onClose: () => void;
  initial: ProductData | null;
  isEdit: boolean;
  onSave: (p: ProductData) => void;
  onRemove: () => void;
  categorySlug: string | null;
}) {
  const [title, setTitle] = useState(initial?.title ?? "");
  const [url, setUrl] = useState(initial?.url ?? "");
  const [mrp, setMrp] = useState(initial?.mrp ?? "");
  const [price, setPrice] = useState(initial?.price ?? "");
  const [imageUrl, setImageUrl] = useState(initial?.imageUrl ?? "");
  const [realImageUrl, setRealImageUrl] = useState(initial?.realImageUrl ?? "");
  const [couponCode, setCouponCode] = useState(initial?.couponCode ?? "");
  const [couponLabel, setCouponLabel] = useState(initial?.couponLabel ?? "");
  const [description, setDescription] = useState(initial?.description ?? "");
  const [goodFor, setGoodFor] = useState(initial?.goodFor ?? "");
  const [skipIf, setSkipIf] = useState(initial?.skipIf ?? "");
  const [variant, setVariant] = useState(initial?.variant ?? "");
  const [quantity, setQuantity] = useState(initial?.quantity ?? "");
  const [check, setCheck] = useState<LinkCheckResult | null>(null);
  const [checking, setChecking] = useState(false);
  const [imageUploading, setImageUploading] = useState(false);
  const [photoTarget, setPhotoTarget] = useState<"store" | "real">("store");
  const photoTargetRef = useRef<"store" | "real">("store");
  const [imageError, setImageError] = useState<string | null>(null);
  const imageInputRef = useRef<HTMLInputElement>(null);
  const [prevOpen, setPrevOpen] = useState(false);

  if (open && !prevOpen) {
    setPrevOpen(true);
    setTitle(initial?.title ?? "");
    setUrl(initial?.url ?? "");
    setMrp(initial?.mrp ?? "");
    setPrice(initial?.price ?? "");
    setImageUrl(initial?.imageUrl ?? "");
    setRealImageUrl(initial?.realImageUrl ?? "");
    setCouponCode(initial?.couponCode ?? "");
    setCouponLabel(initial?.couponLabel ?? "");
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

  const urlChangedSinceCheck =
    check != null && !!check.url && sanitizeProductUrl(url.trim()) !== check.url;

  useEffect(() => {
    const trimmed = url.trim();
    if (!open || check || checking || trimmed.length < 12) return;
    if (!/^https:\/\//i.test(trimmed)) return;
    const t = setTimeout(() => {
      void checkUrl();
    }, 800);
    return () => clearTimeout(t);
    // Debounce keyed on the typed URL only. checkUrl/checking are read as
    // in-flight guards on purpose: including them would restart the timer on
    // every state flip and never let the check settle.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [url, open]);

  const uploadImage = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = "";
    if (!file) return;
    const target = photoTargetRef.current;
    const localUrl = URL.createObjectURL(file);
    if (target === "store") setImageUrl(localUrl);
    else setRealImageUrl(localUrl);
    setImageUploading(true);
    setImageError(null);
    try {
      const fd = new FormData();
      fd.set("file", file);
      const res = await fetch("/api/products/upload-image", { method: "POST", body: fd });
      const json = await res.json().catch(() => ({}));
      if (!res.ok || !json.url) {
        const msg = typeof json?.error === "string" ? json.error : (json?.error?.message ?? `Upload failed (${res.status})`);
        setImageError(msg);
        if (target === "store") setImageUrl("");
        else setRealImageUrl("");
        URL.revokeObjectURL(localUrl);
        return;
      }
      if (target === "store") setImageUrl(json.url);
      else setRealImageUrl(json.url);
    } catch {
      setImageError("Upload failed - please try again");
      if (target === "store") setImageUrl("");
      else setRealImageUrl("");
      URL.revokeObjectURL(localUrl);
    } finally {
      setImageUploading(false);
    }
  };

  const mrpNum = parsePriceInput(mrp);
  const priceNum = parsePriceInput(price);
  const pricingInvalid =
    price.trim() === "" ||
    mrp.trim() === "" ||
    mrpNum == null ||
    priceNum == null ||
    (mrpNum != null && priceNum != null && priceNum > mrpNum);
  const saveDisabled =
    !title.trim() ||
    !check?.ok ||
    urlChangedSinceCheck ||
    !realImageUrl.trim() ||
    imageUploading ||
    checking ||
    pricingInvalid;

  const priceError =
    pricingInvalid && (mrp.trim() !== "" || price.trim() !== "")
      ? "Enter a valid MRP and selling price (selling price cannot exceed MRP)."
      : null;

  const stillNeeded: string[] = [];
  if (!url.trim()) stillNeeded.push("paste the product link");
  else if (!check?.ok) stillNeeded.push("check the product link");
  else if (urlChangedSinceCheck) stillNeeded.push("check the link again after editing it");
  if (!title.trim()) stillNeeded.push("add the product name");
  if (pricingInvalid && !priceError) stillNeeded.push("enter MRP and selling price");
  if (!realImageUrl.trim()) stillNeeded.push("add your photo");
  const blockerHint = checking
    ? "Checking the link"
    : imageUploading
      ? "Uploading photo"
      : stillNeeded.length > 0
        ? `Still needed: ${stillNeeded.join("  -  ")}`
        : null;

  const panelRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!open) return;
    panelRef.current?.querySelector<HTMLElement>("input, textarea, button")?.focus({ preventScroll: true });
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") onClose();
    };
    document.addEventListener("keydown", onKey);
    return () => document.removeEventListener("keydown", onKey);
  }, [open, onClose]);

  if (!open) return null;

  return (
    <div className="up-sheetOverlay" role="dialog" aria-modal="true" aria-label={isEdit ? "Edit product" : "Link product"} onClick={onClose}>
      <div className="up-sheetPanel" ref={panelRef} onClick={(e) => e.stopPropagation()}>
        <div className="up-sheetHeader">
          <button type="button" onClick={onClose} aria-label="Close" className="up-sheetIcon">
            <ChevronLeft size={18} strokeWidth={1.75} />
          </button>
          <span className="up-sheetTitle">{isEdit ? "Edit product" : "Link product"}</span>
          <button type="button" onClick={onClose} aria-label="Close" className="up-sheetIcon">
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

          <ProductFormFields
            title={title}
            setTitle={setTitle}
            url={url}
            setUrl={setUrl}
            mrp={mrp}
            setMrp={setMrp}
            price={price}
            setPrice={setPrice}
            quantity={quantity}
            setQuantity={setQuantity}
            variant={variant}
            setVariant={setVariant}
            imageUrl={imageUrl}
            setImageUrl={setImageUrl}
            realImageUrl={realImageUrl}
            setRealImageUrl={setRealImageUrl}
            couponCode={couponCode}
            setCouponCode={setCouponCode}
            couponLabel={couponLabel}
            setCouponLabel={setCouponLabel}
            goodFor={goodFor}
            setGoodFor={setGoodFor}
            skipIf={skipIf}
            setSkipIf={setSkipIf}
            description={description}
            setDescription={setDescription}
            check={check}
            setCheck={setCheck}
            checking={checking}
            checkUrl={checkUrl}
            imageUploading={imageUploading}
            imageError={imageError}
            photoTarget={photoTarget}
            setPhotoTarget={(v) => {
              setPhotoTarget(v);
              photoTargetRef.current = v;
            }}
            imageInputRef={imageInputRef}
            categorySlug={categorySlug}
          />

          {priceError && <p className="up-error" role="alert">{priceError}</p>}
          {saveDisabled && blockerHint && (
            <p className="up-section-hint" aria-live="polite">{blockerHint}</p>
          )}

          <button
            type="button"
            disabled={saveDisabled}
            onClick={() => {
              if (!check?.ok) return;
              onSave({
                title: title.trim(),
                url: check.url ?? url.trim(),
                mrp: mrp.trim(),
                price: price.trim(),
                imageUrl: imageUrl.trim() || undefined,
                realImageUrl: realImageUrl.trim() || undefined,
                couponCode: couponCode.trim() || undefined,
                couponLabel: couponLabel.trim() || undefined,
                description: description.trim() || undefined,
                goodFor: goodFor.trim() || undefined,
                skipIf: skipIf.trim() || undefined,
                variant: variant.trim() || undefined,
                quantity: quantity.trim() || undefined,
                storeName: check.store?.name ?? undefined,
              });
            }}
            className="up-btn up-btn--primary up-btn--block"
          >
            {isEdit ? "Save changes" : "Add product"}
          </button>

          {isEdit && (
            <button type="button" onClick={onRemove} className="up-btn up-btn--danger up-btn--block">
              <Trash2 size={16} strokeWidth={1.75} />
              Remove product
            </button>
          )}
        </div>
      </div>
    </div>
  );
}
