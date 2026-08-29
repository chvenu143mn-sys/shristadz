"use client";
import { useRef, useState } from "react";
import { ChevronLeft, X, Trash2 } from "lucide-react";
import type { ProductData, LinkCheckResult } from "../types";
import { ProductFormFields } from "./ProductFormFields";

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

          <ProductFormFields
            title={title}
            setTitle={setTitle}
            url={url}
            setUrl={setUrl}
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
            setPhotoTarget={setPhotoTarget}
            imageInputRef={imageInputRef}
          />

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
