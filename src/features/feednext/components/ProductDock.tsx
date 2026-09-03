"use client";

import { ExternalLink, Ticket } from "lucide-react";
import type { FeedVideo } from "@/features/feed/FeedDataSource";
import { destinationDomain } from "@/lib/product-url";
import { formatPrice } from "@/utils/format";

type ProductDockProps = {
  video: FeedVideo;
  onOpen: () => void;
  style?: React.CSSProperties;
};

export function ProductDock({ video, onOpen, style }: ProductDockProps) {
  const product = video.products[0];
  if (!product) return null;

  const store = product.storeName ?? destinationDomain(product.url) ?? "Store";
  const price = product.price ? formatPrice(product.price) : "";
  const mrpNum = product.mrp ? Number.parseFloat(product.mrp) : null;
  const priceNum = product.price ? Number.parseFloat(product.price) : null;
  const showMrp = mrpNum != null && Number.isFinite(mrpNum) && priceNum != null && Number.isFinite(priceNum) && priceNum < mrpNum;
  const discount =
    product.discountPercent && Number.isFinite(Number.parseFloat(product.discountPercent))
      ? Math.round(Number.parseFloat(product.discountPercent))
      : null;
  const image = product.realImageUrl || product.imageUrl;
  const extra = video.products.length - 1;

  const total = video.products.length;

  return (
    <div className="fn-dock" style={style}>
      {total > 1 && <span className="fn-dock-label">Products · 1/{total}</span>}
      <div className="fn-dock-row">
        <button
          type="button"
          className="fn-product-card"
          onClick={onOpen}
          aria-label={`View product: ${product.title}`}
        >
          {image ? (
            // eslint-disable-next-line @next/next/no-img-element
            <img src={image} alt="" className="fn-product-img" width={48} height={48} loading="lazy" />
          ) : (
            <span className="fn-product-img" aria-hidden />
          )}
          <span className="fn-product-meta">
            <span className="fn-product-title">{product.title}</span>
            <span className="fn-product-sub">
              <span className="fn-product-store">{store}</span>
              {(price || showMrp) && (
                <>
                  <span aria-hidden>·</span>
                  {showMrp && <s className="fn-product-mrp">{formatPrice(product.mrp)}</s>}
                  {price && <span className="fn-product-price">{price}</span>}
                </>
              )}
              {discount != null && <span className="fn-product-discount">{discount}% off</span>}
              {product.couponCode && (
                <span className="fn-product-coupon">
                  <Ticket size={10} strokeWidth={2} aria-hidden />
                  {product.couponCode}
                </span>
              )}
            </span>
          </span>
          <span className="fn-product-cta">
            Shop
            <ExternalLink size={12} strokeWidth={2.2} aria-hidden />
          </span>
        </button>
        {extra > 0 && (
          <button type="button" className="fn-dock-more" onClick={onOpen} aria-label={`${extra} more products`}>
            +{extra}
          </button>
        )}
      </div>
    </div>
  );
}
