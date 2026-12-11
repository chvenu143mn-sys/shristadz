"use client";

import { useCallback, useEffect, useState } from "react";
import { RefreshCw, ShoppingBag, MousePointerClick, Copy, Eye, TrendingUp } from "lucide-react";
import { colors as C } from "@/design-system";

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

function Sparkline({ points, color, width, height }: { points: number[]; color: string; width: number; height: number }) {
  if (points.length < 2) return null;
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
    <svg viewBox={`0 0 ${width} ${height}`} width="100%" height={height} style={{ display: "block" }}>
      <polyline
        points={coords.join(" ")}
        fill="none"
        stroke={color}
        strokeWidth={2}
        strokeLinecap="round"
        strokeLinejoin="round"
      />
      <circle cx={width} cy={Number(coords[coords.length - 1].split(",")[1])} r={3} fill={color} />
    </svg>
  );
}

function Kpi({ label, value, delta, icon }: { label: string; value: string; delta: ReturnType<typeof pct>; icon?: React.ReactNode }) {
  return (
    <div className="rounded-rmd border border-line bg-surface p-4">
      <div className="flex items-center justify-between">
        <span className="text-caption font-medium text-ink-3">{label}</span>
        {icon ? <span className="text-ink-4">{icon}</span> : null}
      </div>
      <div className="mt-1 text-[26px] font-bold leading-none tracking-tight text-ink tabular-nums">{value}</div>
      <div className="mt-2 flex items-center gap-1.5">
        {delta ? (
          <>
            <span className="text-micro font-semibold" style={{ color: delta.up ? C.success : C.error }}>
              {delta.up ? "▲" : "▼"} {delta.label}
            </span>
            <span className="text-micro text-ink-4">vs prev</span>
          </>
        ) : (
          <span className="text-micro text-ink-4">no previous period</span>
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

  const load = useCallback(async (signal?: AbortSignal) => {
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
  }, [range]);

  useEffect(() => {
    const controller = new AbortController();
    void load(controller.signal);
    return () => controller.abort();
  }, [load]);

  const totals = data?.totals;
  const prev = data?.prevTotals;

  return (
    <div className="mx-auto w-full max-w-[960px] px-4 py-6 sm:px-6">
      <div className="mb-5 flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-[24px] font-bold tracking-tight text-ink">Brand dashboard</h1>
          <p className="mt-1 text-label text-ink-3">Product &amp; deal performance</p>
        </div>
        <div className="flex items-center gap-2 rounded-rmd border border-line bg-surface-2 p-1">
          {RANGES.map((r) => (
            <button
              key={r.id}
              type="button"
              onClick={() => setRange(r.id)}
              className={`rounded-rmd px-3 py-1.5 text-label font-semibold transition-colors ${
                range === r.id ? "" : "text-ink-3 hover:text-ink"
              }`}
              style={range === r.id ? { background: C.ink, color: C.bg } : undefined}
            >
              {r.label}
            </button>
          ))}
        </div>
      </div>

      <div className="flex items-center gap-1 border-b border-line pb-3">
        {(["dashboard", "deals"] as const).map((s) => (
          <button
            key={s}
            type="button"
            onClick={() => setSection(s)}
            className={`rounded-rmd px-3.5 py-1.5 text-label font-semibold transition-colors ${
              section === s ? "" : "text-ink-3 hover:text-ink"
            }`}
            style={section === s ? { background: C.accentSoft, color: C.accent } : undefined}
          >
            {s === "dashboard" ? "Dashboard" : "All deals"}
          </button>
        ))}
      </div>

      {status === "loading" && (
        <div className="flex items-center gap-2 rounded-rmd border border-line bg-surface px-4 py-6 text-label text-ink-3">
          <RefreshCw size={15} className="animate-spin" /> Loading brand analytics…
        </div>
      )}

      {status === "error" && (
        <div className="rounded-rmd border border-line bg-surface px-4 py-6">
          <p className="text-label text-ink-2">Couldn&apos;t load analytics</p>
          <button type="button" onClick={() => void load()} className="mt-3 rounded-rmd bg-accent-cta px-4 py-2 text-label font-semibold text-accent-ink">
            Try again
          </button>
        </div>
      )}

      {status === "ready" && totals && data && (
        <div className="flex flex-col gap-5">
          {/* KPI row — 4up on desktop, scroll strip on mobile */}
          <div className="grid grid-flow-col auto-cols-[150px] gap-3 overflow-x-auto pb-1 md:grid-flow-row md:auto-cols-auto md:grid-cols-4 md:overflow-visible md:pb-0">
            <Kpi label="Impressions" value={fmt(totals.impressions)} delta={pct(totals.impressions, prev?.impressions ?? 0)} icon={<Eye size={15} />} />
            <Kpi label="Product opens" value={fmt(totals.opens)} delta={pct(totals.opens, prev?.opens ?? 0)} icon={<ShoppingBag size={15} />} />
            <Kpi label="Store clicks" value={fmt(totals.storeClicks)} delta={pct(totals.storeClicks, prev?.storeClicks ?? 0)} icon={<MousePointerClick size={15} />} />
            <Kpi label="Coupon copies" value={fmt(totals.couponCopies)} delta={pct(totals.couponCopies, prev?.couponCopies ?? 0)} icon={<Copy size={15} />} />
          </div>

          {section === "deals" ? (
            <div className="flex flex-col gap-5">
              <div>
                <h2 className="text-[24px] font-bold tracking-tight text-ink">All deals</h2>
                <p className="mt-1 text-label text-ink-3">{deals?.deals.length ?? 0} deals · tap a deal for per-deal analytics</p>
              </div>
              <div className="flex flex-wrap gap-2">
                {(["all", "active", "ended", "draft"] as const).map((f) => (
                  <button
                    key={f}
                    type="button"
                    onClick={() => setDealFilter(f)}
                    className={`rounded-full px-3.5 py-1.5 text-label font-semibold transition-colors ${dealFilter === f ? "" : "border border-line text-ink-3 hover:text-ink"}`}
                    style={dealFilter === f ? { background: C.ink, color: C.bg } : undefined}
                  >
                    {f === "all" ? "All" : f[0].toUpperCase() + f.slice(1)}
                  </button>
                ))}
              </div>
              <div className="flex flex-col gap-3">
                {(deals?.deals ?? [])
                  .filter((d) => dealFilter === "all" || d.status.toLowerCase() === dealFilter)
                  .map((d) => (
                    <a
                      key={d.deal_id}
                      href={`/brand/deals/${d.deal_id}/analytics?range=${range}`}
                      className="flex items-center gap-4 rounded-rmd border border-line bg-surface p-4 transition-colors hover:bg-surface-2"
                    >
                      <div className="h-10 w-10 rounded-r border border-line" style={{ background: `linear-gradient(135deg, ${C.surface3}, ${C.surface})` }} />
                      <div className="min-w-0 flex-1">
                        <div className="truncate text-label font-semibold text-ink">{d.title}</div>
                        <div className="mt-1 flex flex-wrap gap-x-4 gap-y-0.5 text-caption text-ink-4">
                          <span>{fmt(d.impressions)} impressions</span>
                          <span>{fmt(d.opens)} opens</span>
                          <span>{fmt(d.clicks)} clicks</span>
                          <span>{fmt(d.coupons)} coupons</span>
                        </div>
                      </div>
                      <div className="text-right">
                        <span className={`rounded-full border border-line px-2.5 py-1 text-micro font-semibold ${d.status.toLowerCase() === "active" ? "text-ok" : "text-ink-4"}`}>
                          {d.status}
                        </span>
                      </div>
                    </a>
                  ))}
              </div>
              {(deals?.deals ?? []).filter((d) => dealFilter === "all" || d.status.toLowerCase() === dealFilter).length === 0 && (
                <div className="rounded-rmd border border-line bg-surface px-5 py-10 text-center text-caption text-ink-4">No deals match this filter.</div>
              )}
            </div>
          ) : data.daily.length === 0 && data.products.length === 0 ? (
            <div className="rounded-rmd border border-line bg-surface px-5 py-10 text-center">
              <p className="text-label text-ink-2">No product activity in this period yet</p>
              <p className="mt-1 text-caption text-ink-4">When viewers interact with your tagged products, it will show up here.</p>
            </div>
          ) : (
            <>
              <div className="grid grid-cols-1 gap-5 lg:grid-cols-[1.6fr_1fr]">
                <div className="rounded-rmd border border-line bg-surface p-5">
                  <div className="mb-4 flex items-center justify-between">
                    <h3 className="text-body font-semibold text-ink">Opens vs clicks</h3>
                    <span className="text-caption text-ink-4">daily · {range.replace("d", "")} days</span>
                  </div>
                  <div className="flex items-center gap-4 text-caption">
                    <span className="flex items-center gap-1.5 text-ink-2"><i className="inline-block h-2 w-2 rounded-full" style={{ background: C.accent }} /> Opens</span>
                    <span className="flex items-center gap-1.5 text-ink-3"><i className="inline-block h-2 w-2 rounded-full" style={{ background: C.ink4 }} /> Clicks</span>
                  </div>
                  <div className="mt-3">
                    <Sparkline points={data.daily.map((d) => d.opens)} color={C.accent} width={560} height={140} />
                    <Sparkline points={data.daily.map((d) => d.clicks)} color={C.ink4} width={560} height={140} />
                  </div>
                </div>

                <div className="rounded-rmd border border-line bg-surface p-5">
                  <h3 className="mb-4 text-body font-semibold text-ink">Deal performance</h3>
                  <div className="flex items-center justify-around py-2">
                    <div className="text-center">
                      <div className="text-[22px] font-bold text-ink tabular-nums">{fmt(totals.impressions)}</div>
                      <div className="text-caption text-ink-4">Impressions</div>
                    </div>
                    <TrendingUp size={16} className="text-ink-4" />
                    <div className="text-center">
                      <div className="text-[22px] font-bold text-ink tabular-nums">{fmt(totals.opens)}</div>
                      <div className="text-caption text-ink-4">Opens</div>
                    </div>
                    <TrendingUp size={16} className="text-ink-4" />
                    <div className="text-center">
                      <div className="text-[22px] font-bold text-ink tabular-nums">{fmt(totals.storeClicks)}</div>
                      <div className="text-caption text-ink-4">Clicks</div>
                    </div>
                  </div>
                  <div className="mt-4 space-y-2 border-t border-line pt-4">
                    <div className="flex items-center justify-between text-label">
                      <span className="text-ink-2">Open rate</span>
                      <span className="font-semibold text-ink tabular-nums">
                        {totals.impressions > 0 ? Math.round((100 * totals.opens) / totals.impressions * 10) / 10 : 0}%
                      </span>
                    </div>
                    <div className="flex items-center justify-between text-label">
                      <span className="text-ink-2">Click rate (of opens)</span>
                      <span className="font-semibold text-ink tabular-nums">
                        {totals.opens > 0 ? Math.round((100 * totals.storeClicks) / totals.opens * 10) / 10 : 0}%
                      </span>
                    </div>
                    <div className="flex items-center justify-between text-label">
                      <span className="text-ink-2">Returning shoppers</span>
                      <span className="font-semibold text-ink tabular-nums">{deals?.overall.returningShopperPct ?? 0}%</span>
                    </div>
                  </div>
                </div>
              </div>

              <div className="rounded-rmd border border-line bg-surface">
                <h3 className="border-b border-line px-5 py-4 text-body font-semibold text-ink">Top products</h3>
                {/* Desktop table */}
                <div className="hidden md:block">
                  <table className="w-full text-left text-label">
                    <thead>
                      <tr className="border-b border-line text-caption text-ink-4">
                        <th className="px-5 py-2.5 font-medium">Product</th>
                        <th className="px-5 py-2.5 text-right font-medium">Impressions</th>
                        <th className="px-5 py-2.5 text-right font-medium">Opens</th>
                        <th className="px-5 py-2.5 text-right font-medium">Clicks</th>
                        <th className="px-5 py-2.5 text-right font-medium">Coupons</th>
                      </tr>
                    </thead>
                    <tbody>
                      {data.products.map((p) => (
                        <tr key={p.productLinkId} className="border-b border-line last:border-0">
                          <td className="px-5 py-3 font-semibold text-ink">{p.title ?? "Untitled product"}</td>
                          <td className="px-5 py-3 text-right text-ink-2 tabular-nums">{fmt(p.impressions)}</td>
                          <td className="px-5 py-3 text-right text-ink-2 tabular-nums">{fmt(p.opens)}</td>
                          <td className="px-5 py-3 text-right text-ink-2 tabular-nums">{fmt(p.clicks)}</td>
                          <td className="px-5 py-3 text-right text-ink-2 tabular-nums">{fmt(p.coupons)}</td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
                {/* Mobile list */}
                <div className="md:hidden">
                  {data.products.map((p, i) => (
                    <div key={p.productLinkId} className={`flex items-center gap-3 px-5 py-3.5 ${i > 0 ? "border-t border-line" : ""}`}>
                      <div className="min-w-0 flex-1">
                        <div className="truncate text-label font-semibold text-ink">{p.title ?? "Untitled product"}</div>
                        <div className="mt-0.5 text-caption text-ink-4">
                          {fmt(p.impressions)} impressions · {fmt(p.opens)} opens · {fmt(p.clicks)} clicks
                        </div>
                      </div>
                      <div className="text-right">
                        <div className="text-label font-bold text-ink tabular-nums">{fmt(p.coupons)}</div>
                        <div className="text-caption text-ink-4">coupons</div>
                      </div>
                    </div>
                  ))}
                </div>
                {data.products.length === 0 && (
                  <div className="px-5 py-8 text-center text-caption text-ink-4">No products with activity in this period.</div>
                )}
              </div>
            </>
          )}
        </div>
      )}
    </div>
  );
}
