"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { ExternalLink, MousePointerClick, Package } from "lucide-react";
import type { FeedVideo } from "@/types/feed";
import { destinationDomain } from "@/lib/product-url";
import { optimizedImageUrl } from "@/lib/image";
import { formatCount, formatPrice } from "@/utils/format";
import { sendFeedEvents } from "../interactions";
import { CouponCopy } from "@/lib/ui/CouponCopy";

type ProductDockProps = {
  video: FeedVideo;
  active: boolean;
  onOpen: (productId?: string) => void;
  style?: React.CSSProperties;
};

export function ProductDock({ video, active, onOpen, style }: ProductDockProps) {
  const products = video.products;
  const total = products.length;
  const first = products[0];
  const [page, setPage] = useState(0);
  const trackRef = useRef<HTMLDivElement | null>(null);
  const [freshClicks, setFreshClicks] = useState<Record<string, number>>({});

  // Fresh per-link open counts: the feed payload is a snapshot (and may come
  // from the anon cache), so the trust signal would drift to zero/stale.
  // Same no-store refresh the product sheet and desktop rail already do.
  useEffect(() => {
    if (!active) return;
    if (products.length === 0) return;
    let alive = true;
    const ids = products.map((p) => p.id);
    Promise.all(
      ids.map((id) =>
        fetch(`/api/products/${encodeURIComponent(id)}/clicks`, { cache: "no-store" })
          .then((r) => (r.ok ? r.json() : null))
          .then((j: { clickCount?: number } | null) => [id, j?.clickCount] as const)
          .catch(() => [id, null] as const)
      )
    ).then((rows) => {
      if (!alive) return;
      setFreshClicks((prev) => {
        const next = { ...prev };
        for (const [id, n] of rows) {
          if (typeof n === "number") next[id] = n;
        }
        return next;
      });
    });
    return () => {
      alive = false;
    };
    // Refresh on slide change only: re-running when the product list identity
    // changes mid-slide would fire a request per render of the dock's children.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [video.id, active]);

  const onScroll = useCallback(() => {
    const el = trackRef.current;
    if (!el) return;
    const card = el.querySelector<HTMLElement>("[data-product-card]");
    const w = card ? card.offsetWidth + 8 : el.clientWidth;
    if (w > 0) {
      const i = Math.round(el.scrollLeft / w);
      setPage((prev) => (prev === i ? prev : Math.max(0, Math.min(total - 1, i))));
    }
  }, [total]);

  // The dock only renders over the active slide, so mounting + paging IS the
  // impression. Once per product per session keeps replay-scrolls honest.
  useEffect(() => {
    if (!active) return;
    const p = products[page];
    if (!p) return;
    try {
      const key = `getnayi:pi:${video.id}:${p.id}`;
      if (sessionStorage.getItem(key)) return;
      sessionStorage.setItem(key, "1");
    } catch {
      // Same impression de-duplication key as FeedDesktopSide  -  one extra impression is the acceptable failure.
    }
    sendFeedEvents([{ type: "product_impression", targetId: video.id, meta: { productId: p.id } }]);
  }, [active, page, video.id, products]);

  if (!first) return null;

  const renderCard = (index: number) => {
    const product = products[index];
    const store = product.storeName ?? destinationDomain(product.url) ?? "Store";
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
    const clicks = Math.max(freshClicks[product.id] ?? 0, product.clickCount ?? 0);
    const image = product.realImageUrl || product.imageUrl;
    return (
      <div key={product.id} data-product-card className="fn-product-card">
        {image ? (
          // eslint-disable-next-line @next/next/no-img-element
          <img
            src={optimizedImageUrl(image, { width: 104, height: 104, fit: "cover" })}
            alt=""
            className="fn-product-img"
            width={52}
            height={52}
            loading="lazy"
          />
        ) : (
          <span className="fn-product-img fn-product-img--empty" aria-hidden>
            <Package size={20} strokeWidth={1.75} />
          </span>
        )}
        <span className="fn-product-meta">
          <span className="fn-product-title">{product.title}</span>
          <span className="fn-product-facts" aria-label="Price and offers">
            {price && <span className="fn-product-price">{price}</span>}
            {showMrp && <s className="fn-product-mrp">{formatPrice(product.mrp)}</s>}
            {discount != null && <span className="fn-product-discount">{discount}% off</span>}
            {product.couponCode && (
              <CouponCopy code={product.couponCode} size="sm" videoId={video.id} productId={product.id} />
            )}
          </span>
          <span className="fn-product-clicks">
            <MousePointerClick size={10} strokeWidth={2} aria-hidden />
            <span className="fn-product-store">{store}</span>
            <span aria-hidden>·</span>
            {formatCount(clicks)} store {clicks === 1 ? "click" : "clicks"}
          </span>
        </span>
        <button
          type="button"
          className="fn-product-cta"
          onClick={() => onOpen(product.id)}
          aria-label={`Shop product ${index + 1} of ${total}: ${product.title}`}
        >
          Shop
          <ExternalLink size={12} strokeWidth={2.2} aria-hidden />
        </button>
      </div>
    );
  };

  return (
    <div className="fn-dock" style={style}>
      {total > 1 && (
        <span className="fn-dock-dots" aria-live="polite" aria-label={`Product ${page + 1} of ${total}`}>
          {products.map((p, i) => (
            <span key={p.id} aria-hidden className={i === page ? "fn-dock-dot fn-dock-dot--active" : "fn-dock-dot"} />
          ))}
        </span>
      )}
      {total > 1 ? (
        <div
          ref={trackRef}
          className="fn-dock-track"
          onScroll={onScroll}
          role="region"
          aria-roledescription="carousel"
          aria-label={`${total} products  -  swipe to browse`}
        >
          {products.map((_, i) => renderCard(i))}
        </div>
      ) : (
        renderCard(0)
      )}
    </div>
  );
}
