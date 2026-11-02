"use client";

import { ShieldCheck, Ticket, MousePointerClick, Check, Copy } from "lucide-react";
import { useEffect, useRef, useState } from "react";
import { enqueueEvent } from "@/lib/batch-events";
import type { ProductDetailProduct } from "@/features/products/productDetail";
import { formatCount, formatPrice } from "@/utils/format";

type ProductHeadProps = {
  product: ProductDetailProduct;
  nonAffiliateDisclosure: string | null;
  linkUnavailable: boolean | string;
};

export function ProductHead({ product, nonAffiliateDisclosure, linkUnavailable }: ProductHeadProps) {
  const mrpNum = product.mrp ? Number.parseFloat(product.mrp) : null;
  const priceNum = product.price ? Number.parseFloat(product.price) : null;
  const showMrp = mrpNum != null && Number.isFinite(mrpNum) && (priceNum == null || priceNum < mrpNum);
  const [copied, setCopied] = useState(false);
  const [titleExpanded, setTitleExpanded] = useState(false);
  const [descExpanded, setDescExpanded] = useState(false);
  const [freshClicks, setFreshClicks] = useState<number | null>(null);
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null);

  useEffect(() => () => {
    if (timer.current) clearTimeout(timer.current);
  }, []);
  useEffect(() => {
    setCopied(false);
    setTitleExpanded(false);
    setDescExpanded(false);
    setFreshClicks(null);
    let alive = true;
    fetch(`/api/products/${encodeURIComponent(product.id)}/clicks`, { cache: "no-store" })
      .then((r) => (r.ok ? r.json() : null))
      .then((json) => {
        if (alive && json && typeof json.clickCount === "number") setFreshClicks(json.clickCount);
      })
      .catch(() => {});
    return () => {
      alive = false;
    };
  }, [product.id]);
  const clickCount = Math.max(freshClicks ?? 0, product.clickCount ?? 0);

  const copyCoupon = async () => {
    if (!product.couponCode) return;
    try {
      await navigator.clipboard.writeText(product.couponCode);
      setCopied(true);
      if (product.videoId) {
        enqueueEvent({
          type: "coupon_copy",
          targetId: product.videoId,
          meta: { productId: product.id },
          at: Date.now(),
        });
      }
      if (timer.current) clearTimeout(timer.current);
      timer.current = setTimeout(() => setCopied(false), 1600);
    } catch {
      setCopied(false);
    }
  };
  const discountNum = product.discountPercent ? Number.parseFloat(product.discountPercent) : NaN;
  const showDiscount = Number.isFinite(discountNum);
  const titleNeedsToggle = product.title.length > 72;
  const descNeedsToggle = (product.description?.length ?? 0) > 140;

  return (
    <>
      <div className="pd-head">
        <h1 className={titleNeedsToggle ? `pd-title ${titleExpanded ? "pd-title--expanded" : "pd-title--clamped"}` : "pd-title"}>{product.title}</h1>
        {titleNeedsToggle && (
          <button
            type="button"
            className="pd-text-toggle"
            aria-expanded={titleExpanded}
            aria-label={titleExpanded ? "Collapse product title" : "Show full product title"}
            onClick={() => setTitleExpanded((expanded) => !expanded)}
          >
            {titleExpanded ? "Less" : "More"}
          </button>
        )}
        {(product.price || showMrp) && (
          <p className="pd-price-row">
            {product.price && <span className="pd-price">{formatPrice(product.price)}</span>}
            {showMrp && <s className="pd-mrp">{formatPrice(product.mrp)}</s>}
            {showDiscount && (
              <span className="pd-discount">{Math.round(discountNum)}% OFF</span>
            )}
          </p>
        )}
        <p className="pd-price-note">Price as shown by the creator  -  may have changed at the store</p>
      </div>

      <div className="pd-fact-strip" aria-label="Product facts">
        {(product.couponCode || product.couponLabel) && (
          <button
            type="button"
            onClick={copyCoupon}
            aria-live="polite"
            aria-label={copied ? `Coupon code ${product.couponCode} copied` : `Copy coupon code ${product.couponCode ?? ""}`}
            className="pd-coupon pd-coupon--copy"
          >
            {copied ? (
              <Check size={13} strokeWidth={2.5} aria-hidden />
            ) : (
              <Ticket size={13} strokeWidth={1.75} aria-hidden />
            )}
            {product.couponLabel ? (
              <span>
                {product.couponLabel}
                {product.couponCode && (
                  <strong className="pd-coupon-code"> Code: {product.couponCode}</strong>
                )}
              </span>
            ) : (
              <span>
                Coupon: <strong className="pd-coupon-code">{product.couponCode}</strong>
              </span>
            )}
            <span className="pd-coupon-action">
              {copied ? <Check size={12} strokeWidth={2.5} aria-hidden /> : <Copy size={12} strokeWidth={2} aria-hidden />}
              {copied ? "Copied" : "Copy"}
            </span>
          </button>
        )}

        <span className="pd-clicks">
          <MousePointerClick size={13} strokeWidth={1.75} aria-hidden />
          {formatCount(clickCount)} store {clickCount === 1 ? "click" : "clicks"}
        </span>

        {product.isAffiliate && <span className="pd-affiliate-note">Affiliate link  -  the creator may earn a commission</span>}

        {nonAffiliateDisclosure && (
          <span className="pd-disclosure">
            <span className="pd-chip">
              <ShieldCheck size={12} strokeWidth={1.75} />
              {nonAffiliateDisclosure}
            </span>
          </span>
        )}
      </div>

      {(product.goodFor || product.skipIf) && (
        <div className="pd-verdict">
          {product.goodFor && (
            <p>
              <strong>Good for:</strong> {product.goodFor}
            </p>
          )}
          {product.skipIf && (
            <p>
              <strong>Skip if:</strong> {product.skipIf}
            </p>
          )}
        </div>
      )}

      {product.description && (
        <>
          <p className={descNeedsToggle ? `pd-desc ${descExpanded ? "pd-desc--expanded" : "pd-desc--clamped"}` : "pd-desc"}>{product.description}</p>
          {descNeedsToggle && (
            <button
              type="button"
              className="pd-text-toggle pd-text-toggle--description"
              aria-expanded={descExpanded}
              aria-label={descExpanded ? "Collapse product description" : "Show full product description"}
              onClick={() => setDescExpanded((expanded) => !expanded)}
            >
              {descExpanded ? "Less" : "More"}
            </button>
          )}
        </>
      )}

      {linkUnavailable && <p className="pd-unavailable">The product link for this item is no longer available.</p>}
    </>
  );
}
