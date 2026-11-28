"use client";

import { useRouter } from "next/navigation";
import { BadgeCheck, ChevronLeft, Store, Tag } from "lucide-react";
import { OptimizedImage } from "@/lib/ui/OptimizedImage";
import { CouponCopy } from "@/lib/ui/CouponCopy";
import { openStoreLink } from "@/lib/open-store";
import { trackDealTap } from "@/services/analytics";
import type { DealDetail } from "@/features/deals/loadDeal";
import "@/features/deals/deals.css";

function rupee(n: number): string {
  return `₹${Math.round(n).toLocaleString("en-IN")}`;
}

function endsAtLabel(endsAt: string | null): string | null {
  if (!endsAt) return null;
  const t = Date.parse(endsAt);
  if (Number.isNaN(t)) return null;
  return new Intl.DateTimeFormat("en-IN", {
    day: "numeric",
    month: "short",
    year: "numeric",
    timeZone: "UTC",
  }).format(new Date(t));
}

export function DealDetailClient({ deal }: { deal: DealDetail }) {
  const router = useRouter();
  const endsAt = endsAtLabel(deal.endsAt);

  const goBack = () => {
    if (typeof window !== "undefined" && window.history.length > 1) {
      router.back();
    } else {
      router.push("/deals");
    }
  };

  const shop = (event: React.MouseEvent<HTMLButtonElement>) => {
    event.stopPropagation();
    trackDealTap(deal.id, "deals_page");
    void fetch(`/api/deals/${deal.id}/tap`, { method: "POST" }).catch(() => undefined);
    openStoreLink(deal.url, deal.id);
  };

  return (
    <div className="dl-root dd-root" role="main">
      <h1 className="sr-only">Deal details</h1>
      <div className="dl-topbar">
        <button type="button" className="dl-backbtn" aria-label="Back" onClick={goBack}>
          <ChevronLeft size={22} strokeWidth={2} />
        </button>
        <span className="dl-title">Deal details</span>
      </div>

      <div className="dl-shell dd-shell">
        <article className="dd-card">
          <div className="dd-media">
            {deal.imageUrl ? (
              <OptimizedImage src={deal.imageUrl} alt="" width={640} height={640} priority />
            ) : (
              <span className="dd-media-fallback" aria-hidden>
                <Tag size={36} strokeWidth={1.75} />
              </span>
            )}
            {deal.discountPercent ? (
              <span className="dl-badge dd-badge">{Math.round(deal.discountPercent)}% off</span>
            ) : null}
          </div>

          <div className="dd-body">
            <div className="dd-brandline">
              {deal.brand.image ? (
                <OptimizedImage src={deal.brand.image} alt="" width={22} height={22} />
              ) : null}
              <span>{deal.brand.name}</span>
              {deal.brand.verified ? <BadgeCheck size={15} aria-label="Verified brand" /> : null}
            </div>

            <h2 className="dd-title">{deal.title}</h2>
            {deal.description ? <p className="dd-description">{deal.description}</p> : null}

            <div className="dd-price">
              {deal.salePrice !== null && <span className="dd-sale">{rupee(deal.salePrice)}</span>}
              {deal.mrp !== null && <span className="dd-mrp">{rupee(deal.mrp)}</span>}
              {deal.discountPercent ? (
                <span className="dd-discount">{Math.round(deal.discountPercent)}% off</span>
              ) : null}
            </div>

            {endsAt ? (
              <p className="dd-ends">
                <span>Ends on {endsAt}</span>
              </p>
            ) : null}

            {deal.couponCode ? (
              <div className="dd-coupon-wrap">
                <span className="dd-coupon-label">Coupon code</span>
                <CouponCopy code={deal.couponCode} className="dd-coupon" />
              </div>
            ) : null}

            <button type="button" className="dd-shop" onClick={shop}>
              <Store size={17} strokeWidth={2} aria-hidden />
              Shop
            </button>
          </div>
        </article>
      </div>
    </div>
  );
}
