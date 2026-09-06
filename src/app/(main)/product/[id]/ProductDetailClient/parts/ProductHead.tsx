"use client";

import { ShieldCheck, Ticket, MousePointerClick, Check, Copy } from "lucide-react";
import { useEffect, useRef, useState } from "react";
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
  const [freshClicks, setFreshClicks] = useState<number | null>(null);
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null);

  useEffect(() => () => {
    if (timer.current) clearTimeout(timer.current);
  }, []);
  useEffect(() => {
    setCopied(false);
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
      if (timer.current) clearTimeout(timer.current);
      timer.current = setTimeout(() => setCopied(false), 1600);
    } catch {
      setCopied(false);
    }
  };
  const discountNum = product.discountPercent ? Number.parseFloat(product.discountPercent) : NaN;
  const showDiscount = Number.isFinite(discountNum);

  return (
    <>
      <div className="pd-head">
        <h1 className="pd-title">{product.title}</h1>
        {(product.price || showMrp) && (
          <p className="pd-price-row">
            {product.price && <span className="pd-price">{formatPrice(product.price)}</span>}
            {showMrp && <s className="pd-mrp">{formatPrice(product.mrp)}</s>}
            {showDiscount && (
              <span className="pd-discount">{Math.round(discountNum)}% OFF</span>
            )}
          </p>
        )}
        <p className="pd-price-note">Price as shown by the creator — may have changed at the store</p>
      </div>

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

      <p className="pd-clicks">
        <MousePointerClick size={13} strokeWidth={1.75} aria-hidden />
        {formatCount(clickCount)} {clickCount === 1 ? "person opened" : "people opened"} this product link
      </p>

      {product.isAffiliate && <p className="pd-affiliate-note">Affiliate link — the creator may earn a commission</p>}

      {nonAffiliateDisclosure && (
        <div className="pd-disclosure">
          <span className="pd-chip">
            <ShieldCheck size={12} strokeWidth={1.75} />
            {nonAffiliateDisclosure}
          </span>
        </div>
      )}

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

      {product.description && <p className="pd-desc">{product.description}</p>}

      {linkUnavailable && <p className="pd-unavailable">The product link for this item is no longer available.</p>}
    </>
  );
}
