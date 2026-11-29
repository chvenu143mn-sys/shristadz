"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import { Check, Copy, ExternalLink, MousePointerClick, Package, ShieldCheck, Ticket, X } from "lucide-react";
import type { FeedVideo } from "@/types/feed";
import { useFocusTrap } from "@/hooks/useFocusTrap";
import {
  checkedLabel,
  destinationDomain,
  disclosureLabel,
  isAllowedProductUrl,
  parseStore,
  sanitizeProductUrl,
} from "@/lib/product-url";
import { formatCount, formatPrice } from "@/utils/format";
import { optimizedImageUrl } from "@/lib/image";
import { openStoreLink } from "@/lib/open-store";
import { CouponCopy } from "@/lib/ui/CouponCopy";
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

  const [titleExpanded, setTitleExpanded] = useState(false);
  const [extraOpens, setExtraOpens] = useState(0);
  const [freshClicks, setFreshClicks] = useState<number | null>(null);
  const [copied, setCopied] = useState(false);
  const sheetRef = useRef<HTMLDivElement | null>(null);
  const productId = product?.id ?? null;

  useFocusTrap(sheetRef, Boolean(product));

  // product_open drives creator CTR and per-product click counts, so it must
  // fire for EVERY selection  -  not just the product resolved at mount.
  useEffect(() => {
    setExtraOpens(0);
    setTitleExpanded(false);
    setFreshClicks(null);
    if (!productId) return;
    sendFeedEvents([
      { type: "product_open", targetId: video.id, meta: { productId } },
    ]);
    let alive = true;
    fetch(`/api/products/${encodeURIComponent(productId)}/clicks`, { cache: "no-store" })
      .then((r) => (r.ok ? r.json() : null))
      .then((json) => {
        if (alive && json && typeof json.clickCount === "number") setFreshClicks(json.clickCount);
      })
      .catch(() => {});
    return () => {
      alive = false;
    };
  }, [productId, video.id]);

  if (!product) return null;

  const store = parseStore(product.url);
  const storeName = product.storeName ?? store?.name ?? destinationDomain(product.url) ?? "Store";
  const price = product.price ? formatPrice(product.price) : "";
  const mrpNum = product.mrp ? Number.parseFloat(product.mrp) : null;
  const priceNum = product.price ? Number.parseFloat(product.price) : null;
  const showMrp = mrpNum != null && Number.isFinite(mrpNum) && priceNum != null && Number.isFinite(priceNum) && priceNum < mrpNum;
  const storedDiscount =
    product.discountPercent && Number.isFinite(Number.parseFloat(product.discountPercent))
      ? Math.round(Number.parseFloat(product.discountPercent))
      : null;
  const discount =
    storedDiscount && storedDiscount > 0
      ? storedDiscount
      : showMrp && priceNum && mrpNum
        ? Math.round(((mrpNum - priceNum) / mrpNum) * 100)
        : null;
  const image = product.realImageUrl || product.imageUrl;
  const allowed = isAllowedProductUrl(product.url);
  const cleanUrl = sanitizeProductUrl(product.url);
  const disclosure = video.disclosure ?? (product.isAffiliate ? "AFFILIATE" : null);
  const checked = checkedLabel(product.urlCheckedAt);
  const ctaLabel = allowed ? (store?.ctaLabel ?? `Open ${storeName}`) : "Link unavailable";
  const titleNeedsToggle = product.title.length > 72;
  const clicks = Math.max(freshClicks ?? 0, (product.clickCount ?? 0) + extraOpens);
  const hasOffer = Boolean(price || showMrp || discount != null);
  const hasCoupon = Boolean(product.couponCode || product.couponLabel);
  const hasDetails = Boolean(product.description || product.variant || product.quantity);

  const copyCoupon = async () => {
    if (!product.couponCode) return;
    try {
      await navigator.clipboard.writeText(product.couponCode);
    } catch {
      const ta = document.createElement("textarea");
      ta.value = product.couponCode;
      ta.style.position = "fixed";
      ta.style.opacity = "0";
      document.body.appendChild(ta);
      ta.select();
      try { document.execCommand("copy"); } catch {
        // execCommand is the legacy fallback for the rejected clipboard promise above and throws where unsupported  -  setCopied below runs regardless.
      }
      ta.remove();
    }
    setCopied(true);
    sendFeedEvents([
      { type: "coupon_copy", targetId: video.id, meta: { productId: product.id } },
    ]);
    setTimeout(() => setCopied(false), 1600);
  };

  const handleOpen = () => {
    if (!allowed || !cleanUrl) return;
    sendFeedEvents([
      { type: "store_click", targetId: video.id, meta: { productId: product.id } },
    ]);
    setExtraOpens((n) => n + 1);
    openStoreLink(cleanUrl, product.id);
  };

  return (
    <>
      <div className="fn-sheet-scrim" onClick={onClose} aria-hidden />
      <div className="fn-sheet" ref={sheetRef} role="dialog" aria-modal="true" aria-label="Product details">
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
                <img loading="lazy" decoding="async" src={optimizedImageUrl(image, { width: 240, height: 240, fit: "cover" })}
                  alt=""
                  className="fn-ps-img"
                  width={120}
                  height={120}
                />
              ) : (
                <span className="fn-ps-img fn-ps-img--empty" aria-hidden>
                  <Package size={28} strokeWidth={1.5} />
                </span>
              )}
              <div className="fn-ps-meta">
                <span className={titleNeedsToggle ? `fn-ps-title ${titleExpanded ? "fn-ps-title--expanded" : "fn-ps-title--clamped"}` : "fn-ps-title"}>{product.title}</span>
                {titleNeedsToggle && (
                  <button
                    type="button"
                    className="fn-ps-text-toggle"
                    aria-expanded={titleExpanded}
                    aria-label={titleExpanded ? "Collapse product title" : "Show full product title"}
                    onClick={() => setTitleExpanded((expanded) => !expanded)}
                  >
                    {titleExpanded ? "Less" : "More"}
                  </button>
                )}
                <span className="fn-ps-store">{storeName}</span>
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

            {hasOffer && (
              <div className="fn-ps-offer" aria-label="Price">
                {price && <span className="fn-ps-price">{price}</span>}
                {showMrp && <s className="fn-ps-mrp">{formatPrice(product.mrp)}</s>}
                {discount != null && <span className="fn-ps-discount">{discount}% off</span>}
                {!price && !showMrp && <span className="fn-ps-offer-empty">Price not listed</span>}
              </div>
            )}

            {hasCoupon && (
              <div className="fn-ps-coupon-card">
                <span className="fn-ps-coupon-icon" aria-hidden>
                  <Ticket size={16} strokeWidth={2} />
                </span>
                <span className="fn-ps-coupon-copy">
                  <span className="fn-ps-coupon-label">{product.couponLabel || "Coupon code"}</span>
                  <span className="fn-ps-coupon-hint">
                    {product.couponCode ? "Tap the code to copy it, then paste at checkout" : "Applied automatically at checkout"}
                  </span>
                </span>
                {product.couponCode && (
                  <button
                    type="button"
                    onClick={copyCoupon}
                    aria-live="polite"
                    aria-label={copied ? `Coupon code ${product.couponCode} copied` : `Copy coupon code ${product.couponCode}`}
                    className="fn-ps-coupon"
                  >
                    {copied ? <Check size={13} strokeWidth={2.5} aria-hidden /> : <Copy size={13} strokeWidth={2} aria-hidden />}
                    {copied ? "Copied" : product.couponCode}
                  </button>
                )}
              </div>
            )}

            {(product.goodFor || product.skipIf) && (
              <div className="fn-ps-highlights">
                {product.goodFor && (
                  <div className="fn-ps-highlight fn-ps-highlight--good">
                    <span className="fn-ps-highlight-icon" aria-hidden>
                      <Check size={14} strokeWidth={2.5} />
                    </span>
                    <span className="fn-ps-highlight-copy">
                      <span className="fn-ps-highlight-label">Good for</span>
                      <span className="fn-ps-highlight-text">{product.goodFor}</span>
                    </span>
                  </div>
                )}
                {product.skipIf && (
                  <div className="fn-ps-highlight fn-ps-highlight--skip">
                    <span className="fn-ps-highlight-icon" aria-hidden>
                      <X size={14} strokeWidth={2.5} />
                    </span>
                    <span className="fn-ps-highlight-copy">
                      <span className="fn-ps-highlight-label">Skip if</span>
                      <span className="fn-ps-highlight-text">{product.skipIf}</span>
                    </span>
                  </div>
                )}
              </div>
            )}

            {hasDetails && (
              <section className="fn-ps-section" aria-label="Product details">
                {product.description && (
                  <>
                    <h3 className="fn-ps-section-title">About this product</h3>
                    <p className="fn-ps-desc">{product.description}</p>
                  </>
                )}
                {(product.variant || product.quantity) && (
                  <dl className="fn-ps-specs">
                    {product.variant && (
                      <div className="fn-ps-spec">
                        <dt>Variant</dt>
                        <dd>{product.variant}</dd>
                      </div>
                    )}
                    {product.quantity && (
                      <div className="fn-ps-spec">
                        <dt>Quantity</dt>
                        <dd>{product.quantity}</dd>
                      </div>
                    )}
                  </dl>
                )}
              </section>
            )}

            <div className="fn-ps-foot">
              <span className="fn-ps-clicks">
                <MousePointerClick size={12} strokeWidth={2} aria-hidden />
                {formatCount(clicks)} store {clicks === 1 ? "click" : "clicks"}
              </span>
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
