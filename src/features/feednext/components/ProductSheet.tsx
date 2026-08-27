"use client";

import { useEffect, useMemo, useState } from "react";
import { ExternalLink, ShieldCheck, X } from "lucide-react";
import type { FeedVideo } from "@/features/feed/FeedDataSource";
import {
  checkedLabel,
  destinationDomain,
  disclosureLabel,
  isAllowedProductUrl,
  parseStore,
  sanitizeProductUrl,
} from "@/lib/product-url";
import { formatPrice } from "@/utils/format";
import { sendFeedEvents } from "../interactions";

type ProductSheetProps = {
  video: FeedVideo;
  initialProductId?: string;
  onClose: () => void;
};

export function ProductSheet({ video, initialProductId, onClose }: ProductSheetProps) {
  const [selectedId, setSelectedId] = useState<string | null>(
    initialProductId ?? video.products[0]?.id ?? null
  );

  const product = useMemo(
    () => video.products.find((p) => p.id === selectedId) ?? video.products[0],
    [video.products, selectedId]
  );

  useEffect(() => {
    if (!product) return;
    sendFeedEvents([
      { type: "product_open", targetId: video.id, meta: { productId: product.id } },
    ]);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  if (!product) return null;

  const store = parseStore(product.url);
  const storeName = product.storeName ?? store?.name ?? destinationDomain(product.url) ?? "Store";
  const price = product.price ? formatPrice(product.price) : "";
  const image = product.realImageUrl || product.imageUrl;
  const allowed = isAllowedProductUrl(product.url);
  const cleanUrl = sanitizeProductUrl(product.url);
  const disclosure = video.disclosure ?? (product.isAffiliate ? "AFFILIATE" : null);
  const checked = checkedLabel(product.urlCheckedAt);
  const ctaLabel = allowed ? (store?.ctaLabel ?? `Open ${storeName}`) : "Link unavailable";

  const handleOpen = () => {
    if (!allowed || !cleanUrl) return;
    sendFeedEvents([
      { type: "store_click", targetId: video.id, meta: { productId: product.id } },
    ]);
    window.open(cleanUrl, "_blank", "noopener,noreferrer");
  };

  return (
    <>
      <div className="fn-sheet-scrim" onClick={onClose} aria-hidden />
      <div className="fn-sheet" role="dialog" aria-modal="true" aria-label="Product details">
        <div className="fn-sheet-panel">
          <div className="fn-sheet-header">
            <span className="fn-sheet-title">
              {video.products.length > 1 ? `Products (${video.products.length})` : "Product"}
            </span>
            <button type="button" className="fn-sheet-close" onClick={onClose} aria-label="Close">
              <X size={16} strokeWidth={2.2} />
            </button>
          </div>
          <div className="fn-sheet-body">
            <div className="fn-ps-head">
              {image ? (
                // eslint-disable-next-line @next/next/no-img-element
                <img src={image} alt="" className="fn-ps-img" width={88} height={88} />
              ) : (
                <span className="fn-ps-img" aria-hidden />
              )}
              <div className="fn-ps-meta">
                <span className="fn-ps-title">{product.title}</span>
                <span className="fn-ps-store">{storeName}</span>
                {price && <span className="fn-ps-price">{price}</span>}
              </div>
            </div>
            {video.products.length > 1 && (
              <div className="fn-chip-row" style={{ marginTop: 12 }}>
                {video.products.map((p, i) => (
                  <button
                    key={p.id}
                    type="button"
                    className="fn-chip"
                    style={
                      p.id === product.id
                        ? { background: "var(--fn-frost-strong)", color: "var(--fn-ink)" }
                        : undefined
                    }
                    onClick={() => setSelectedId(p.id)}
                    aria-pressed={p.id === product.id}
                  >
                    {i + 1}. {p.title.length > 24 ? `${p.title.slice(0, 24)}…` : p.title}
                  </button>
                ))}
              </div>
            )}
            {(product.goodFor || product.skipIf) && (
              <div className="fn-ps-rows">
                {product.goodFor && (
                  <div className="fn-ps-row">
                    <span className="fn-ps-row-label">Good for</span>
                    <span>{product.goodFor}</span>
                  </div>
                )}
                {product.skipIf && (
                  <div className="fn-ps-row">
                    <span className="fn-ps-row-label">Skip if</span>
                    <span>{product.skipIf}</span>
                  </div>
                )}
              </div>
            )}
            {disclosure && (
              <div className="fn-disclosure">
                <ShieldCheck size={14} strokeWidth={2} aria-hidden />
                <span>
                  {disclosureLabel(disclosure)}
                  {checked ? ` · ${checked}` : ""}
                </span>
              </div>
            )}
          </div>
          <button
            type="button"
            className="fn-sheet-cta"
            onClick={handleOpen}
            disabled={!allowed}
            style={!allowed ? { background: "var(--fn-surface-2)", color: "var(--fn-ink-3)" } : undefined}
          >
            {ctaLabel}
            {allowed && <ExternalLink size={16} strokeWidth={2.2} aria-hidden />}
          </button>
        </div>
      </div>
    </>
  );
}
