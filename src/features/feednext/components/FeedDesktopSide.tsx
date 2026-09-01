"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { Home, Search, Plus, Bell, User, Bookmark, ExternalLink, Ticket } from "lucide-react";
import type { FeedVideo } from "@/features/feed/FeedDataSource";
import { destinationDomain, isAllowedProductUrl, sanitizeProductUrl } from "@/lib/product-url";
import { formatPrice } from "@/utils/format";
import { sendFeedEvents } from "../interactions";

type FeedDesktopSideProps = {
  video: FeedVideo;
  onOpenProduct: () => void;
};

function NavRail() {
  const pathname = usePathname();
  const items = [
    { href: "/feed", label: "Home", icon: Home },
    { href: "/discover", label: "Discover", icon: Search },
    { href: "/activity", label: "Activity", icon: Bell },
    { href: "/profile", label: "Profile", icon: User },
  ];
  return (
    <nav className="fn-dt-nav" aria-label="Primary">
      <Link href="/feed" className="fn-dt-navBrand" aria-label="Getnayi home">
        <svg width="26" height="26" viewBox="0 0 48 48" fill="none" aria-hidden>
          <rect x="2" y="2" width="44" height="44" rx="12" fill="#FF6A00" />
          <path
            d="M31 17.5c-1.6-1.7-4-2.5-6.8-2.5-5 0-8.2 2.6-8.2 6.4 0 3.5 2.7 5.1 7.3 6.1 3.6.8 4.7 1.4 4.7 2.7 0 1.4-1.5 2.3-4.2 2.3-2.9 0-5.3-1-6.9-2.7L14 33c2 2.3 5.2 3.5 9 3.5 5.4 0 8.7-2.6 8.7-6.6 0-3.6-2.7-5.2-7.6-6.2-3.4-.7-4.4-1.3-4.4-2.5 0-1.3 1.4-2.1 3.9-2.1 2.5 0 4.6.8 6 2.3l1.4-3.9Z"
            fill="#FFFFFF"
          />
        </svg>
        <span className="fn-dt-navBrandText">Getnayi</span>
      </Link>
      {items.map(({ href, label, icon: Icon }) => {
        const active = pathname === href || pathname.startsWith(href + "/");
        return (
          <Link
            key={href}
            href={href}
            className={active ? "fn-dt-navLink active" : "fn-dt-navLink"}
            aria-current={active ? "page" : undefined}
          >
            <Icon size={20} strokeWidth={active ? 2 : 1.75} />
            {label}
          </Link>
        );
      })}
      <Link href="/upload" className="fn-dt-navCreate">
        <Plus size={17} strokeWidth={2.4} />
        Create
      </Link>
      <div className="fn-dt-navFoot">
        <Link href="/saved" className="fn-dt-navFootLink">
          <Bookmark size={18} strokeWidth={1.75} />
          Saved
        </Link>
      </div>
    </nav>
  );
}

export function FeedDesktopSide({ video, onOpenProduct }: FeedDesktopSideProps) {
  const products = video.products;
  const primary = products[0];

  return (
    <div className="fn-dt" aria-hidden={false}>
      <div className="fn-dt-left">
        <NavRail />
      </div>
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
              Products linked by the creator appear here. Tap the video to discover more.
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
