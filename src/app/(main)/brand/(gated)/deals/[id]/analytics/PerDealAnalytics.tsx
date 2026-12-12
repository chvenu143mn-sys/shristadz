"use client";

import { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import { ArrowLeft, RefreshCw } from "lucide-react";

type DealRange = "d7" | "d30" | "d90" | "all";
const RANGES: Array<{ id: DealRange; label: string }> = [
  { id: "d7", label: "7D" },
  { id: "d30", label: "30D" },
  { id: "d90", label: "90D" },
  { id: "all", label: "All time" },
];

type DealRow = {
  id: string;
  title: string;
  status: string;
  createdAt: string;
  startsAt: string | null;
  endsAt: string | null;
  brandId: string;
};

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

function fmt(n: number): string {
  if (n >= 1_000_000) return `${(n / 1_000_000).toFixed(1)}M`;
  if (n >= 1_000) return `${(n / 1_000).toFixed(1)}k`;
  return String(n);
}

function Kpi({ label, value, sub }: { label: string; value: string; sub?: string }) {
  return (
    <div className="bd-kpi">
      <div className="bd-kpi__top">
        <span className="bd-kpi__label">{label}</span>
      </div>
      <div className="bd-kpi__value">{value}</div>
      {sub ? <div className="bd-kpi__delta">{sub}</div> : null}
    </div>
  );
}

export function PerDealAnalytics({ dealId }: { dealId: string }) {
  const [range, setRange] = useState<DealRange>("d30");
  const [deal, setDeal] = useState<DealRow | null>(null);
  const [stats, setStats] = useState<DealStats | null>(null);
  const [status, setStatus] = useState<"loading" | "ready" | "error">("loading");

  const load = useCallback(async () => {
    setStatus("loading");
    try {
      const res = await fetch(`/api/brand/deals/${dealId}/analytics?range=${range}`, {
        cache: "no-store",
      });
      if (!res.ok) throw new Error(`HTTP ${res.status}`);
      const json = (await res.json()) as { deal: DealRow; stats: DealStats | null };
      setDeal(json.deal);
      setStats(json.stats);
      setStatus("ready");
    } catch {
      setStatus("error");
    }
  }, [dealId, range]);

  useEffect(() => {
    load();
  }, [load]);

  const lifetime = stats?.lifetime ?? [];
  const lifetimeMax = Math.max(1, ...lifetime.map((l) => l.opens));

  return (
    <div className="br-root br-root--wide">
      <div className="bd-head">
        <h1 className="bd-title">Deal analytics</h1>
        <p className="bd-sub">
          {deal?.title ?? "…"} · {deal?.status ?? ""}
        </p>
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
        <Link href="/brand/dashboard" className="bd-back">
          <ArrowLeft size={13} aria-hidden />
          All deals
        </Link>
      </div>

      {status === "loading" && (
        <div className="bd-body">
          <div className="bd-loading">
            <RefreshCw size={15} className="animate-spin" /> Loading deal analytics…
          </div>
        </div>
      )}

      {status === "error" && (
        <div className="bd-body">
          <div className="bd-error">
            <p>Couldn&apos;t load analytics</p>
            <button type="button" onClick={load} className="bd-retry">
              Try again
            </button>
          </div>
        </div>
      )}

      {status === "ready" && deal && (
        <div className="bd-body">
          <div className="bd-kpis">
            <Kpi label="Impressions" value={fmt(stats?.impressions ?? 0)} />
            <Kpi
              label="Opens"
              value={fmt(stats?.opens ?? 0)}
              sub={
                stats && stats.impressions > 0
                  ? `${Math.round(((100 * stats.opens) / stats.impressions) * 10) / 10}% open rate`
                  : undefined
              }
            />
            <Kpi
              label="Store clicks"
              value={fmt(stats?.clicks ?? 0)}
              sub={
                stats && stats.opens > 0
                  ? `${Math.round(((100 * stats.clicks) / stats.opens) * 10) / 10}% of opens`
                  : undefined
              }
            />
            <Kpi label="Coupon copies" value={fmt(stats?.coupons ?? 0)} />
          </div>

          <div className="bd-grid-2">
            <div className="bd-card bd-card--pad">
              <div className="bd-card__row">
                <h3 className="bd-card__title">Lifetime curve</h3>
                <span className="bd-card__meta">opens by day since publish</span>
              </div>
              {lifetime.length >= 2 ? (
                <>
                  <div className="bd-spark">
                    <svg viewBox="0 0 560 150" aria-hidden>
                      <g className="bd-chart__grid">
                        <line x1="0" y1="50" x2="560" y2="50" />
                        <line x1="0" y1="100" x2="560" y2="100" />
                      </g>
                      <polyline
                        className="bd-chart__line"
                        points={lifetime
                          .map(
                            (l, i) =>
                              `${(i / (lifetime.length - 1)) * 560},${
                                140 - (l.opens / lifetimeMax) * 118
                              }`,
                          )
                          .join(" ")}
                      />
                    </svg>
                  </div>
                  <div className="bd-chart__axis">
                    <span>Day {lifetime[0].day_offset}</span>
                    <span>Day {lifetime[Math.floor(lifetime.length / 2)].day_offset}</span>
                    <span>Day {lifetime[lifetime.length - 1].day_offset}</span>
                  </div>
                </>
              ) : (
                <p className="bd-empty__sub">Not enough data yet in this window.</p>
              )}
            </div>

            <div className="bd-card bd-card--pad">
              <div className="bd-card__row">
                <h3 className="bd-card__title">Conversion</h3>
              </div>
              <div>
                {[
                  { label: "Impressions", value: stats?.impressions ?? 0 },
                  { label: "Opens", value: stats?.opens ?? 0 },
                  { label: "Store clicks", value: stats?.clicks ?? 0 },
                  { label: "Coupon copies", value: stats?.coupons ?? 0 },
                ].map((s) => {
                  const w =
                    (stats?.impressions ?? 0) > 0
                      ? Math.max(2, Math.round((s.value / (stats?.impressions ?? 1)) * 100))
                      : 0;
                  return (
                    <div key={s.label} className="bd-bar">
                      <div className="bd-bar__top">
                        <span>{s.label}</span>
                        <b>{fmt(s.value)}</b>
                      </div>
                      <div className="bd-bar__track">
                        <div className="bd-bar__fill" style={{ width: `${w}%` }} />
                      </div>
                    </div>
                  );
                })}
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
