"use client";

import { useCallback, useEffect, useState } from "react";
import { RefreshCw, ShoppingBag, MousePointerClick, Copy, Eye, TrendingUp, ChevronRight } from "lucide-react";

type BrandRange = "d7" | "d30" | "d90";

type DealStats = {
  deal_id: string;
  title: string;
  status: string;
  starts_at: string | null;
  ends_at: string | null;
  published_at: string;
  impressions: number;
  opens: number;
  clicks: number;
  coupons: number;
  lifetime: Array<{ day_offset: number; impressions: number; opens: number }>;
};

type DealsPayload = {
  overall: {
    impressions: number;
    opens: number;
    clicks: number;
    coupons: number;
    returningShopperPct: number;
  };
  deals: DealStats[];
};

type Dashboard = {
  totals: { impressions: number; opens: number; storeClicks: number; couponCopies: number };
  prevTotals: { impressions: number; opens: number; storeClicks: number; couponCopies: number };
  daily: Array<{ day: string; impressions: number; opens: number; clicks: number; coupons: number }>;
  products: Array<{
    productLinkId: string;
    title: string | null;
    impressions: number;
    opens: number;
    clicks: number;
    coupons: number;
  }>;
};

const RANGES: Array<{ id: BrandRange; label: string }> = [
  { id: "d7", label: "7D" },
  { id: "d30", label: "30D" },
  { id: "d90", label: "90D" },
];

function fmt(n: number): string {
  if (n >= 1_000_000) return `${(n / 1_000_000).toFixed(1)}M`;
  if (n >= 1_000) return `${(n / 1_000).toFixed(1)}k`;
  return String(n);
}

function pct(now: number, prev: number): { label: string; up: boolean } | null {
  if (prev === 0) return now > 0 ? { label: "new", up: true } : null;
  const p = Math.round((100 * (now - prev)) / prev);
  if (p === 0) return null;
  return { label: `${Math.abs(p)}%`, up: p > 0 };
}

function Sparkline({ points, tone }: { points: number[]; tone: "opens" | "clicks" }) {
  if (points.length < 2) return null;
  const width = 560;
  const height = 140;
  const max = Math.max(...points, 1);
  const min = Math.min(...points, 0);
  const range = max - min || 1;
  const step = width / (points.length - 1);
  const coords = points.map((v, i) => {
    const x = i * step;
    const y = height - 3 - ((v - min) / range) * (height - 8);
    return `${x.toFixed(1)},${y.toFixed(1)}`;
  });
  return (
    <svg viewBox={`0 0 ${width} ${height}`} aria-hidden>
      <polyline className={`bd-spark__line is-${tone}`} points={coords.join(" ")} />
      <circle
        className={`bd-spark__dot is-${tone}`}
        cx={width}
        cy={Number(coords[coords.length - 1].split(",")[1])}
        r={3}
      />
    </svg>
  );
}

function Kpi({
  label,
  value,
  delta,
  icon,
}: {
  label: string;
  value: string;
  delta: ReturnType<typeof pct>;
  icon?: React.ReactNode;
}) {
  return (
    <div className="bd-kpi">
      <div className="bd-kpi__top">
        <span className="bd-kpi__label">{label}</span>
        {icon ? <span className="bd-kpi__icon">{icon}</span> : null}
      </div>
      <div className="bd-kpi__value">{value}</div>
      <div className={`bd-kpi__delta ${delta ? (delta.up ? "is-up" : "is-down") : ""}`}>
        {delta ? (
          <>
            <b>
              {delta.up ? "▲" : "▼"} {delta.label}
            </b>
            <span>vs prev</span>
          </>
        ) : (
          <span>no previous period</span>
        )}
      </div>
    </div>
  );
}

export function BrandDashboardClient() {
  const [range, setRange] = useState<BrandRange>("d30");
  const [data, setData] = useState<Dashboard | null>(null);
  const [deals, setDeals] = useState<DealsPayload | null>(null);
  const [status, setStatus] = useState<"loading" | "ready" | "error">("loading");
  const [section, setSection] = useState<"dashboard" | "deals">("dashboard");
  const [dealFilter, setDealFilter] = useState<"all" | "active" | "ended" | "draft">("all");

  const load = useCallback(
    async (signal?: AbortSignal) => {
      setStatus("loading");
      try {
        const [res, dealsRes] = await Promise.all([
          fetch(`/api/brand/dashboard?range=${range}`, { cache: "no-store", signal }),
          fetch(`/api/brand/deals-analytics?range=${range}`, { cache: "no-store", signal }),
        ]);
        if (signal?.aborted) return;
        if (!res.ok || !dealsRes.ok) throw new Error(`HTTP ${res.status}`);
        const json = (await res.json()) as { dashboard: Dashboard };
        const dj = (await dealsRes.json()) as { deals: DealsPayload };
        if (signal?.aborted) return;
        setData(json.dashboard);
        setDeals(dj.deals);
        setStatus("ready");
      } catch {
        if (signal?.aborted) return;
        setStatus("error");
      }
    },
    [range],
  );

  useEffect(() => {
    const controller = new AbortController();
    void load(controller.signal);
    return () => controller.abort();
  }, [load]);

  const totals = data?.totals;
  const prev = data?.prevTotals;
  const filteredDeals = (deals?.deals ?? []).filter(
    (d) => dealFilter === "all" || d.status.toLowerCase() === dealFilter,
  );

  return (
    <div className="br-root br-root--wide">
      <div className="bd-head">
        <h1 className="bd-title">Brand dashboard</h1>
        <p className="bd-sub">Product &amp; deal performance</p>
      </div>

      <div className="bd-toolbar">
        <div className="bd-seg">
          {RANGES.map((r) => (
            <button
              key={r.id}
              type="button"
              onClick={() => setRange(r.id)}
              className={`bd-seg__btn ${range === r.id ? "is-on" : ""}`}
            >
              {r.label}
            </button>
          ))}
        </div>
      </div>

      <div className="bd-tabs">
        {(["dashboard", "deals"] as const).map((s) => (
          <button
            key={s}
            type="button"
            onClick={() => setSection(s)}
            className={`bd-tab ${section === s ? "is-on" : ""}`}
          >
            {s === "dashboard" ? "Dashboard" : "All deals"}
          </button>
        ))}
      </div>

      {status === "loading" && (
        <div className="bd-body">
          <div className="bd-loading">
            <RefreshCw size={15} className="animate-spin" /> Loading brand analytics…
          </div>
        </div>
      )}

      {status === "error" && (
        <div className="bd-body">
          <div className="bd-error">
            <p>Couldn&apos;t load analytics</p>
            <button type="button" onClick={() => void load()} className="bd-retry">
              Try again
            </button>
          </div>
        </div>
      )}

      {status === "ready" && totals && data && (
        <div className="bd-body">
          <div className="bd-kpis">
            <Kpi
              label="Impressions"
              value={fmt(totals.impressions)}
              delta={pct(totals.impressions, prev?.impressions ?? 0)}
              icon={<Eye size={14} />}
            />
            <Kpi
              label="Product opens"
              value={fmt(totals.opens)}
              delta={pct(totals.opens, prev?.opens ?? 0)}
              icon={<ShoppingBag size={14} />}
            />
            <Kpi
              label="Store clicks"
              value={fmt(totals.storeClicks)}
              delta={pct(totals.storeClicks, prev?.storeClicks ?? 0)}
              icon={<MousePointerClick size={14} />}
            />
            <Kpi
              label="Coupon copies"
              value={fmt(totals.couponCopies)}
              delta={pct(totals.couponCopies, prev?.couponCopies ?? 0)}
              icon={<Copy size={14} />}
            />
          </div>

          {section === "deals" ? (
            <>
              <div className="bd-card__row">
                <h2 className="bd-card__title">All deals</h2>
                <span className="bd-card__meta">
                  {deals?.deals.length ?? 0} deals · tap for per-deal analytics
                </span>
              </div>

              <div className="bd-seg">
                {(["all", "active", "ended", "draft"] as const).map((f) => (
                  <button
                    key={f}
                    type="button"
                    onClick={() => setDealFilter(f)}
                    className={`bd-seg__btn ${dealFilter === f ? "is-on" : ""}`}
                  >
                    {f === "all" ? "All" : f[0].toUpperCase() + f.slice(1)}
                  </button>
                ))}
              </div>

              <div className="bd-deals">
                {filteredDeals.map((d) => (
                  <a
                    key={d.deal_id}
                    href={`/brand/deals/${d.deal_id}/analytics?range=${range}`}
                    className="bd-deal"
                  >
                    <div className="bd-deal__top">
                      <span
                        className={`bd-badge ${
                          d.status.toLowerCase() === "active" ? "bd-badge--on" : ""
                        }`}
                      >
                        {d.status}
                      </span>
                      <span className="bd-count">{fmt(d.impressions)} impressions</span>
                    </div>
                    <h3 className="bd-deal__title">{d.title}</h3>
                    <div className="bd-deal__meta">
                      <span>
                        <b>{fmt(d.opens)}</b> opens
                      </span>
                      <span>
                        <b>{fmt(d.clicks)}</b> clicks
                      </span>
                      <span>
                        <b>{fmt(d.coupons)}</b> coupons
                      </span>
                    </div>
                  </a>
                ))}
              </div>

              {filteredDeals.length === 0 && (
                <div className="bd-empty">
                  <p className="bd-empty__title">No deals match this filter.</p>
                </div>
              )}
            </>
          ) : data.daily.length === 0 && data.products.length === 0 ? (
            <div className="bd-empty">
              <p className="bd-empty__title">No product activity in this period yet</p>
              <p className="bd-empty__sub">
                When viewers interact with your tagged products, it will show up here.
              </p>
            </div>
          ) : (
            <>
              <div className="bd-grid-2">
                <div className="bd-card bd-card--pad">
                  <div className="bd-card__row">
                    <h3 className="bd-card__title">Opens vs clicks</h3>
                    <span className="bd-card__meta">
                      daily · {range.replace("d", "")} days
                    </span>
                  </div>
                  <div className="bd-legend">
                    <span className="is-opens">
                      <i />
                      Opens
                    </span>
                    <span className="is-clicks">
                      <i />
                      Clicks
                    </span>
                  </div>
                  <div className="bd-spark">
                    <Sparkline points={data.daily.map((d) => d.opens)} tone="opens" />
                    <Sparkline points={data.daily.map((d) => d.clicks)} tone="clicks" />
                  </div>
                </div>

                <div className="bd-card bd-card--pad">
                  <div className="bd-card__row">
                    <h3 className="bd-card__title">Deal performance</h3>
                  </div>
                  <div className="bd-funnel">
                    <div className="bd-funnel__cell">
                      <b>{fmt(totals.impressions)}</b>
                      <span>Impressions</span>
                    </div>
                    <TrendingUp size={14} className="bd-funnel__arrow" />
                    <div className="bd-funnel__cell">
                      <b>{fmt(totals.opens)}</b>
                      <span>Opens</span>
                    </div>
                    <TrendingUp size={14} className="bd-funnel__arrow" />
                    <div className="bd-funnel__cell">
                      <b>{fmt(totals.storeClicks)}</b>
                      <span>Clicks</span>
                    </div>
                  </div>
                  <div className="bd-rows">
                    <div className="bd-row">
                      <span>Open rate</span>
                      <b>
                        {totals.impressions > 0
                          ? Math.round(((100 * totals.opens) / totals.impressions) * 10) / 10
                          : 0}
                        %
                      </b>
                    </div>
                    <div className="bd-row">
                      <span>Click rate (of opens)</span>
                      <b>
                        {totals.opens > 0
                          ? Math.round(((100 * totals.storeClicks) / totals.opens) * 10) / 10
                          : 0}
                        %
                      </b>
                    </div>
                    <div className="bd-row">
                      <span>Returning shoppers</span>
                      <b>{deals?.overall.returningShopperPct ?? 0}%</b>
                    </div>
                  </div>
                </div>
              </div>

              <div className="bd-card">
                <div className="bd-card__head">
                  <h3 className="bd-card__title">Top products</h3>
                  <span className="bd-card__meta">{data.products.length} products</span>
                </div>
                <div className="bd-products">
                  {data.products.map((p) => (
                    <div key={p.productLinkId} className="bd-product">
                      <div className="bd-product__body">
                        <div className="bd-product__title">{p.title ?? "Untitled product"}</div>
                        <div className="bd-product__meta">
                          {fmt(p.impressions)} impressions · {fmt(p.opens)} opens ·{" "}
                          {fmt(p.clicks)} clicks
                        </div>
                      </div>
                      <div className="bd-product__end">
                        <b>{fmt(p.coupons)}</b>
                        <span>coupons</span>
                      </div>
                    </div>
                  ))}
                </div>
                {data.products.length === 0 && (
                  <div className="bd-empty">
                    <p className="bd-empty__title">No products with activity in this period.</p>
                  </div>
                )}
              </div>

              <p className="bd-foot">
                <ChevronRight size={12} aria-hidden /> Analytics refresh on every range change.
              </p>
            </>
          )}
        </div>
      )}
    </div>
  );
}
