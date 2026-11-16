"use client";

import { useEffect, useState } from "react";
import { ExternalLink, MousePointerClick } from "lucide-react";
import type { FeedVideo } from "@/types/feed";
import { destinationDomain, isAllowedProductUrl, sanitizeProductUrl } from "@/lib/product-url";
import { optimizedImageUrl } from "@/lib/image";
import { OptimizedImage } from "@/lib/ui/OptimizedImage";
import { formatCount, formatPrice } from "@/utils/format";
import { CouponCopy } from "@/lib/ui/CouponCopy";
import { openStoreLink } from "@/lib/open-store";
import { sendFeedEvents } from "../interactions";

type FeedDesktopSideProps = {
  video: FeedVideo | undefined;
  onOpenProduct: (productId?: string) => void;
};

export function FeedDesktopSide({ video, onOpenProduct }: FeedDesktopSideProps) {
  const products = video?.products ?? [];
  const [page, setPage] = useState(0);
  const [freshClicks, setFreshClicks] = useState<number | null>(null);
  useEffect(() => {
    setPage(0);
  }, [video?.id]);
  const primary = products.length > 0 ? products[Math.min(page, products.length - 1)] : undefined;

  // The right rail shows only the active slide's products; paging to the next
  // product is its own impression. Once per product per session. The rail is
  // container-driven (viewport >= 952px with the 232px sidebar), so this gate
  // matches the rendered rail rather than the desktop breakpoint.
  useEffect(() => {
    if (!window.matchMedia("(min-width: 952px)").matches) return;
    if (!video || !primary) return;
    try {
      const key = `getnayi:pi:${video.id}:${primary.id}`;
      if (sessionStorage.getItem(key)) return;
      sessionStorage.setItem(key, "1");
    } catch {
      // Product impressions are de-duplicated with this key; without storage we may log one extra impression.
    }
    sendFeedEvents([
      { type: "product_impression", targetId: video.id, meta: { productId: primary.id } },
    ]);
  }, [video, primary, page]);

  useEffect(() => {
    if (!window.matchMedia("(min-width: 952px)").matches) return;
    setFreshClicks(null);
    if (!primary) return;
    let alive = true;
    fetch(`/api/products/${encodeURIComponent(primary.id)}/clicks`, { cache: "no-store" })
      .then((r) => (r.ok ? r.json() : null))
      .then((json) => {
        if (alive && json && typeof json.clickCount === "number") setFreshClicks(json.clickCount);
      })
      .catch(() => {});
    return () => {
      alive = false;
    };
  }, [primary?.id]);

  const openProduct = (productId?: string) => {
    setPage(0);
    onOpenProduct(productId);
  };

  const openStore = () => {
    if (!video || !primary) return;
    const cleanUrl = sanitizeProductUrl(primary.url);
    if (!cleanUrl || !isAllowedProductUrl(primary.url)) return;
    sendFeedEvents([{ type: "store_click", targetId: video.id, meta: { productId: primary.id } }]);
    openStoreLink(cleanUrl, primary.id);
  };

  return (
    <div className="fn-dt-right" aria-hidden={!primary}>
      {primary && video ? (
        <div className="fn-dt-panel">
          <span className="fn-dt-panelTitle">
            {products.length > 1 ? `In this video · ${Math.min(page, products.length - 1) + 1}/${products.length}` : "In this video"}
          </span>
          {products.length > 1 && (
            <div className="fn-dt-pager" role="radiogroup" aria-label="Products in this video">
              {products.map((p, i) => (
                <button
                  key={p.id}
                  type="button"
                  role="radio"
                  aria-checked={i === Math.min(page, products.length - 1)}
                  onClick={() => setPage(i)}
                  className={i === Math.min(page, products.length - 1) ? "fn-dt-page fn-dt-page--active" : "fn-dt-page"}
                  aria-label={`Product ${i + 1}: ${p.title}`}
                >
                  {i + 1}
                </button>
              ))}
            </div>
          )}
          <div className="fn-dt-product">
            <button type="button" className="fn-dt-product-main" onClick={() => openProduct(primary.id)} aria-label={`View product: ${primary.title}`}>
            {(() => {
              const image = primary.realImageUrl || primary.imageUrl;
              return image ? (
                <OptimizedImage src={image} alt="" className="fn-dt-product-img" />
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
            <span className="fn-dt-product-clicks">
              <MousePointerClick size={11} strokeWidth={2} aria-hidden />
              {formatCount(Math.max(freshClicks ?? 0, primary.clickCount ?? 0))} store{" "}
              {Math.max(freshClicks ?? 0, primary.clickCount ?? 0) === 1 ? "click" : "clicks"}
            </span>
            </button>
            {primary.couponCode && (
              <CouponCopy
                code={primary.couponCode}
                className="fn-dt-product-coupon"
                videoId={video?.id}
                productId={primary.id}
              />
            )}
            <button type="button" className="fn-dt-product-cta" onClick={openStore}>
              View product
              <ExternalLink size={13} strokeWidth={2.2} aria-hidden />
            </button>
          </div>
          {products.length > 1 && (
            <button type="button" className="fn-dt-product-more" onClick={() => openProduct()}>
              View all {products.length} products
            </button>
          )}
        </div>
      ) : (
        <div className="fn-dt-panel" style={{ visibility: "hidden" }} />
      )}
    </div>
  );
}
