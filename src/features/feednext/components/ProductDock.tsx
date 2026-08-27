"use client";

import { ExternalLink } from "lucide-react";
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
  const image = product.realImageUrl || product.imageUrl;
  const extra = video.products.length - 1;

  return (
    <div className="fn-dock" style={style}>
      <button
        type="button"
        className="fn-product-card"
        onClick={onOpen}
        aria-label={`View product: ${product.title}`}
      >
        {image ? (
          // eslint-disable-next-line @next/next/no-img-element
          <img src={image} alt="" className="fn-product-img" width={52} height={52} loading="lazy" />
        ) : (
          <span className="fn-product-img" aria-hidden />
        )}
        <span className="fn-product-meta">
          <span className="fn-product-title">{product.title}</span>
          <span className="fn-product-sub">
            <span className="fn-product-store">{store}</span>
            {price && (
              <>
                <span aria-hidden>·</span>
                <span className="fn-product-price">{price}</span>
              </>
            )}
          </span>
        </span>
        <span className="fn-product-cta">
          View
          <ExternalLink size={12} strokeWidth={2.2} aria-hidden />
        </span>
      </button>
      {extra > 0 && (
        <button type="button" className="fn-dock-more" onClick={onOpen} aria-label={`${extra} more products`}>
          +{extra}
        </button>
      )}
    </div>
  );
}
