"use client";

import { ArrowUpRight, ShieldCheck } from "lucide-react";
import { openStoreLink } from "@/lib/open-store";
import { isAllowedProductUrl } from "@/lib/product-url";
import type { ProductDetailProduct } from "@/features/products/productDetail";

type ProductCtaProps = {
  product: ProductDetailProduct;
  storeApproved: boolean;
  linkChecked: string | null;
};

export function ProductCta({ product, storeApproved, linkChecked }: ProductCtaProps) {
  return (
    <>
      {product.url && product.store && storeApproved && (
        <div className="pd-cta-wrap">
          <button
            type="button"
            onClick={() => openStoreLink(product.url, product.id)}
            className="pd-btn-primary"
          >
            {product.store.ctaLabel}
            <ArrowUpRight size={16} strokeWidth={1.75} />
          </button>
          <p className="pd-cta-sub">
            You&rsquo;ll complete your order on <strong>{product.store.domain}</strong>
            {linkChecked && (
              <span className="pd-cta-badge">
                <ShieldCheck size={11} strokeWidth={1.75} />
                {linkChecked}
              </span>
            )}
          </p>
        </div>
      )}

      {product.url && product.store && !storeApproved && (
        <div className="pd-cta-wrap">
          <p className="pd-notice">
            <ShieldCheck size={14} strokeWidth={1.75} />
            <span>This seller hasn&rsquo;t been reviewed yet. Check prices and delivery details on their site before ordering.</span>
          </p>
          {isAllowedProductUrl(product.url) && (
            <button
              type="button"
              onClick={() => openStoreLink(product.url, product.id)}
              className="pd-btn-secondary"
            >
              Visit {product.store.domain}
              <ArrowUpRight size={14} strokeWidth={1.75} />
            </button>
          )}
          <p className="pd-cta-sub">
            Link takes you to <strong>{product.store.domain}</strong>
          </p>
        </div>
      )}
    </>
  );
}
