"use client";

import { ExternalLink, Ticket } from "lucide-react";
import type { FeedVideo } from "@/features/feed/FeedDataSource";
import { destinationDomain, isAllowedProductUrl, sanitizeProductUrl } from "@/lib/product-url";
import { formatPrice } from "@/utils/format";
import { sendFeedEvents } from "../interactions";

type FeedDesktopSideProps = {
  video: FeedVideo;
  onOpenProduct: () => void;
};

export function FeedDesktopSide({ video, onOpenProduct }: FeedDesktopSideProps) {
  const products = video.products;
  const primary = products[0];

  return (
    <div className="fn-dt-right">
      {primary ? (
        <div className="fn-dt-panel">
          <span className="fn-dt-panelTitle">
            {products.length > 1 ? `In this video (${products.length})` : "In this video"}
          </span>
          <button type="button" className="fn-dt-product" onClick={onOpenProduct} aria-label={`View product: ${primary.title}`}>
            {(() => {
              const image = primary.realImageUrl || primary.imageUrl;
              return image ? (
                // eslint-disable-next-line @next/next/no-img-element
                <img src={image} alt="" className="fn-dt-product-img" loading="lazy" />
              ) : null;
            })()}
            <span className="fn-dt-product-title">{primary.title}</span>
            <span className="fn-dt-product-store">
              {primary.storeName ?? destinationDomain(primary.url) ?? "Store"}
            </span>
            <span className="fn-dt-product-priceRow">
              {primary.price && <span className="fn-dt-product-price">{formatPrice(primary.price)}</span>}
              {(() => {
                const mrpNum = primary.mrp ? Number.parseFloat(primary.mrp) : null;
                const priceNum = primary.price ? Number.parseFloat(primary.price) : null;
                const showMrp =
                  mrpNum != null && Number.isFinite(mrpNum) && priceNum != null && Number.isFinite(priceNum) && priceNum < mrpNum;
                return showMrp ? <s className="fn-dt-product-mrp">{formatPrice(primary.mrp)}</s> : null;
              })()}
              {(() => {
                const d = primary.discountPercent ? Number.parseFloat(primary.discountPercent) : null;
                return d != null && Number.isFinite(d) ? (
                  <span className="fn-dt-product-discount">{Math.round(d)}% off</span>
                ) : null;
              })()}
            </span>
            {primary.couponCode && (
              <span className="fn-dt-product-coupon">
                <Ticket size={11} strokeWidth={2} aria-hidden />
                {primary.couponCode}
              </span>
            )}
            <span
              className="fn-dt-product-cta"
              onClick={(e) => {
                e.stopPropagation();
                if (!isAllowedProductUrl(primary.url)) return;
                sendFeedEvents([{ type: "store_click", targetId: video.id, meta: { productId: primary.id } }]);
                window.open(sanitizeProductUrl(primary.url), "_blank", "noopener,noreferrer");
              }}
              role="button"
              tabIndex={0}
              onKeyDown={(e) => {
                if (e.key === "Enter" || e.key === " ") {
                  e.preventDefault();
                  e.stopPropagation();
                  if (!isAllowedProductUrl(primary.url)) return;
                  sendFeedEvents([{ type: "store_click", targetId: video.id, meta: { productId: primary.id } }]);
                  window.open(sanitizeProductUrl(primary.url), "_blank", "noopener,noreferrer");
                }
              }}
            >
              View product
              <ExternalLink size={13} strokeWidth={2.2} aria-hidden />
            </span>
          </button>
          {products.length > 1 && (
            <button type="button" className="fn-dt-product-more" onClick={onOpenProduct}>
              +{products.length - 1} more product{products.length > 2 ? "s" : ""}
            </button>
          )}
        </div>
      ) : (
        <div className="fn-dt-panel">
          <div className="fn-dt-empty">
            Products linked by the creator appear here.
          </div>
        </div>
      )}
    </div>
  );
}
