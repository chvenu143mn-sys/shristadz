"use client";

import { useCallback, useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { ChevronLeft, Tag, Truck, RefreshCw } from "lucide-react";
import { OptimizedImage } from "@/lib/ui/OptimizedImage";
import { CouponCopy } from "@/lib/ui/CouponCopy";
import { type DealCard } from "@/lib/deals";
import type { DealCategory } from "./loadDeals";

type Props = {
  initialItems: DealCard[];
  categories: DealCategory[];
  error?: boolean;
};

function rupee(n: number): string {
  return `₹${Math.round(n).toLocaleString("en-IN")}`;
}

function secondsLeft(endsAt: string | null): number | null {
  if (!endsAt) return null;
  const t = Date.parse(endsAt) - Date.now();
  return Number.isNaN(t) || t <= 0 ? null : t;
}

function endsSoonSignature(items: DealCard[]): string {
  return items
    .map((deal) => {
      const left = secondsLeft(deal.endsAt);
      return left !== null && left < 72 * 3600 * 1000 ? "1" : "0";
    })
    .join("");
}

export function DealsClient({ initialItems, categories, error }: Props) {
  const router = useRouter();
  const [items, setItems] = useState<DealCard[]>(initialItems);
  const [category, setCategory] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);
  const [failed, setFailed] = useState(!!error);
  const [, setTick] = useState(0);

  const goBack = () => {
    if (typeof window !== "undefined" && window.history.length > 1) {
      router.back();
    } else {
      router.push("/feed");
    }
  };

  useEffect(() => {
    let last = endsSoonSignature(items);
    let id: number | null = null;
    const tick = () => {
      const next = endsSoonSignature(items);
      if (next === last) return;
      last = next;
      setTick((n) => n + 1);
    };
    const start = () => {
      if (id === null) id = window.setInterval(tick, 30_000);
    };
    const stop = () => {
      if (id === null) return;
      window.clearInterval(id);
      id = null;
    };
    const onVisibility = () => {
      if (document.visibilityState === "hidden") {
        stop();
        return;
      }
      tick();
      start();
    };
    if (document.visibilityState !== "hidden") start();
    document.addEventListener("visibilitychange", onVisibility);
    return () => {
      stop();
      document.removeEventListener("visibilitychange", onVisibility);
    };
  }, [items]);

  const load = useCallback(async (cat: string | null) => {
    setLoading(true);
    setFailed(false);
    try {
      const qs = new URLSearchParams({ limit: "24" });
      if (cat) qs.set("category", cat);
      const res = await fetch(`/api/deals?${qs}`, { cache: "no-store" });
      if (!res.ok) throw new Error(String(res.status));
      const data = (await res.json()) as { items: DealCard[] };
      setItems(data.items);
      setCategory(cat);
    } catch {
      setFailed(true);
    } finally {
      setLoading(false);
    }
  }, []);

  const goDeal = (id: string) => {
    router.push(`/deals/${id}`);
  };

  const onCardKeyDown = (event: React.KeyboardEvent<HTMLDivElement>, id: string) => {
    if (event.key === "Enter" || event.key === " ") {
      event.preventDefault();
      goDeal(id);
    }
  };

  return (
    <div className="dl-root" role="main">
      <h1 className="sr-only">Deals</h1>
      <div className="dl-topbar">
        <button type="button" className="dl-backbtn" aria-label="Back" onClick={goBack}>
          <ChevronLeft size={22} strokeWidth={2} />
        </button>
        <span className="dl-title">Deals</span>
      </div>

      {categories.length > 0 && (
        <div className="dl-chips" role="tablist" aria-label="Deal categories">
          <button
            type="button"
            role="tab"
            aria-selected={category === null}
            className={`dl-chip${category === null ? " active" : ""}`}
            onClick={() => void load(null)}
          >
            All
          </button>
          {categories.map((c) => (
            <button
              key={c.id}
              type="button"
              role="tab"
              aria-selected={category === c.id}
              className={`dl-chip${category === c.id ? " active" : ""}`}
              onClick={() => void load(c.id)}
            >
              {c.name}
            </button>
          ))}
        </div>
      )}

      <div className="dl-shell">
        {failed ? (
          <div className="dl-error">
            <p className="dl-empty-title">Couldn&apos;t load deals</p>
            <p className="dl-empty-sub">Something went wrong on our side.</p>
            <button type="button" className="dl-retry" onClick={() => void load(category)}>
              <RefreshCw size={14} style={{ marginRight: 6 }} aria-hidden />
              Try again
            </button>
          </div>
        ) : loading ? (
          <div className="dl-skeleton" role="status" aria-label="Loading deals">
            {Array.from({ length: 8 }, (_, i) => (
              <div key={i} className="dl-sk-card" />
            ))}
          </div>
        ) : items.length === 0 ? (
          <div className="dl-empty">
            <Tag size={28} strokeWidth={1.75} color="var(--color-ink3)" aria-hidden />
            <p className="dl-empty-title">No deals right now</p>
            <p className="dl-empty-sub">
              Brands drop offers here  -  check back soon, or browse Discover for products in videos.
            </p>
          </div>
        ) : (
          <div className="dl-grid">
            {items.map((deal) => {
              const left = secondsLeft(deal.endsAt);
              return (
                <div
                  key={deal.id}
                  className="dl-card"
                  role="link"
                  tabIndex={0}
                  aria-label={`View details for ${deal.title}`}
                  onClick={() => goDeal(deal.id)}
                  onKeyDown={(event) => onCardKeyDown(event, deal.id)}
                >
                  <div className="dl-media">
                    {deal.imageUrl ? (
                      <OptimizedImage src={deal.imageUrl} alt="" width={300} height={300} />
                    ) : (
                      <span
                        style={{
                          display: "flex",
                          width: "100%",
                          height: "100%",
                          alignItems: "center",
                          justifyContent: "center",
                          color: "var(--color-ink3)",
                        }}
                      >
                        <Truck size={28} strokeWidth={1.75} aria-hidden />
                      </span>
                    )}
                    {deal.discountPercent ? (
                      <span className="dl-badge">{Math.round(deal.discountPercent)}% off</span>
                    ) : null}
                    {left !== null && left < 72 * 3600 * 1000 ? (
                      <span className="dl-soon">Ends soon</span>
                    ) : null}
                  </div>
                  <div className="dl-body">
                    <span className="dl-name">{deal.title}</span>
                    <span className="dl-price">
                      {deal.salePrice !== null && <span className="dl-sale">{rupee(deal.salePrice)}</span>}
                      {deal.mrp !== null && <span className="dl-mrp">{rupee(deal.mrp)}</span>}
                    </span>
                    <span className="dl-brandline">
                      {deal.brand.image ? <OptimizedImage src={deal.brand.image} alt="" width={18} height={18} /> : null}
                      {deal.brand.name}
                    </span>
                    {deal.couponCode ? (
                      <div className="dl-coupon-wrap">
                        <CouponCopy code={deal.couponCode} size="sm" className="dl-coupon" />
                      </div>
                    ) : null}
                    <button
                      type="button"
                      className="dl-cta"
                      onClick={(event) => {
                        event.stopPropagation();
                        goDeal(deal.id);
                      }}
                    >
                      Show deal
                    </button>
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </div>
    </div>
  );
}
