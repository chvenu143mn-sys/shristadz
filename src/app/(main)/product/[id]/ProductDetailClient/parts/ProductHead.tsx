"use client";

import { ShieldCheck } from "lucide-react";
import type { ProductDetailProduct } from "@/features/products/productDetail";
import { formatPrice } from "@/utils/format";

type ProductHeadProps = {
  product: ProductDetailProduct;
  nonAffiliateDisclosure: string | null;
  linkUnavailable: boolean | string;
};

export function ProductHead({ product, nonAffiliateDisclosure, linkUnavailable }: ProductHeadProps) {
  return (
    <>
      <div className="pd-head">
        <h1 className="pd-title">{product.title}</h1>
        {product.price && <p className="pd-price">{formatPrice(product.price)}</p>}
        <p className="pd-price-note">Price as shown by the creator — may have changed at the store</p>
      </div>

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
