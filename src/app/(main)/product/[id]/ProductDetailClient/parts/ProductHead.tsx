"use client";

import { ShieldCheck, Ticket } from "lucide-react";
import type { ProductDetailProduct } from "@/features/products/productDetail";
import { formatPrice } from "@/utils/format";

type ProductHeadProps = {
  product: ProductDetailProduct;
  nonAffiliateDisclosure: string | null;
  linkUnavailable: boolean | string;
};

export function ProductHead({ product, nonAffiliateDisclosure, linkUnavailable }: ProductHeadProps) {
  const mrpNum = product.mrp ? Number.parseFloat(product.mrp) : null;
  const priceNum = product.price ? Number.parseFloat(product.price) : null;
  const showMrp = mrpNum != null && Number.isFinite(mrpNum) && (priceNum == null || priceNum < mrpNum);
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
        <p className="pd-coupon">
          <Ticket size={13} strokeWidth={1.75} aria-hidden />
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
        </p>
      )}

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
