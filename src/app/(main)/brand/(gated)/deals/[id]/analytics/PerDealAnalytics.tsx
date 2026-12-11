"use client";

import { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import { RefreshCw } from "lucide-react";
import { colors as C } from "@/design-system";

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
    <div className="rounded-rmd border border-line bg-surface p-4">
      <div className="text-caption font-medium text-ink-3">{label}</div>
      <div className="mt-1.5 text-[22px] font-bold leading-none tracking-tight text-ink" style={{ fontVariantNumeric: "tabular-nums" }}>{value}</div>
      {sub ? <div className="mt-1.5 text-micro text-ink-4">{sub}</div> : null}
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
      const res = await fetch(`/api/brand/deals/${dealId}/analytics?range=${range}`, { cache: "no-store" });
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
    <div className="mx-auto w-full max-w-[960px] px-4 py-6 sm:px-6">
      <div className="mb-5 flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-[24px] font-bold tracking-tight text-ink">Deal analytics</h1>
          <p className="mt-1 text-label text-ink-3">{deal?.title ?? "…"} · {deal?.status ?? ""}</p>
        </div>
        <div className="flex items-center gap-2 rounded-rmd border border-line bg-surface-2 p-1">
          {RANGES.map((r) => (
            <button
              key={r.id}
              type="button"
              onClick={() => setRange(r.id)}
              className={`rounded-rmd px-3 py-1.5 text-label font-semibold transition-colors ${range === r.id ? "" : "text-ink-3 hover:text-ink"}`}
              style={range === r.id ? { background: C.ink, color: C.bg } : undefined}
            >
              {r.label}
            </button>
          ))}
        </div>
      </div>

      {status === "loading" && (
        <div className="flex items-center gap-2 rounded-rmd border border-line bg-surface px-4 py-6 text-label text-ink-3">
          <RefreshCw size={15} className="animate-spin" /> Loading deal analytics…
        </div>
      )}

      {status === "error" && (
        <div className="rounded-rmd border border-line bg-surface px-5 py-10 text-center">
          <p className="text-label text-ink-2">Couldn&apos;t load analytics</p>
          <button type="button" onClick={load} className="mt-3 rounded-rmd px-4 py-2 text-label font-semibold text-accent-ink" style={{ background: C.accentCta }}>
            Try again
          </button>
        </div>
      )}

      {status === "ready" && deal && (
        <div className="flex flex-col gap-5">
          <div className="grid grid-flow-col auto-cols-[150px] gap-3 overflow-x-auto pb-1 md:grid-flow-row md:auto-cols-auto md:grid-cols-4 md:overflow-visible md:pb-0">
            <Kpi label="Impressions" value={fmt(stats?.impressions ?? 0)} />
            <Kpi label="Opens" value={fmt(stats?.opens ?? 0)} sub={stats && stats.impressions > 0 ? `${Math.round((100 * stats.opens) / stats.impressions * 10) / 10}% open rate` : undefined} />
            <Kpi label="Store clicks" value={fmt(stats?.clicks ?? 0)} sub={stats && stats.opens > 0 ? `${Math.round((100 * stats.clicks) / stats.opens * 10) / 10}% of opens` : undefined} />
            <Kpi label="Coupon copies" value={fmt(stats?.coupons ?? 0)} />
          </div>

          <div className="grid grid-cols-1 gap-5 lg:grid-cols-[1.6fr_1fr]">
            <div className="rounded-rmd border border-line bg-surface p-5">
              <div className="mb-4 flex items-center justify-between">
                <h3 className="text-body font-semibold text-ink">Lifetime curve</h3>
                <span className="text-caption text-ink-4">opens by day since publish</span>
              </div>
              {lifetime.length >= 2 ? (
                <>
                  <svg viewBox="0 0 560 150" width="100%" style={{ display: "block" }}>
                    <g stroke={C.line} strokeWidth={1}>
                      <line x1="0" y1="50" x2="560" y2="50" /><line x1="0" y1="100" x2="560" y2="100" />
                    </g>
                    <polyline
                      points={lifetime.map((l, i) => `${(i / (lifetime.length - 1)) * 560},${140 - (l.opens / lifetimeMax) * 118}`).join(" ")}
                      fill="none"
                      stroke={C.accent}
                      strokeWidth={2.5}
                      strokeLinecap="round"
                      strokeLinejoin="round"
                    />
                  </svg>
                  <div className="mt-1 flex justify-between text-micro text-ink-4">
                    <span>Day {lifetime[0].day_offset}</span>
                    <span>Day {lifetime[Math.floor(lifetime.length / 2)].day_offset}</span>
                    <span>Day {lifetime[lifetime.length - 1].day_offset}</span>
                  </div>
                </>
              ) : (
                <p className="text-caption text-ink-4">Not enough data yet in this window.</p>
              )}
            </div>

            <div className="rounded-rmd border border-line bg-surface p-5">
              <h3 className="mb-4 text-body font-semibold text-ink">Conversion</h3>
              <div className="flex flex-col gap-4">
                {[
                  { label: "Impressions", value: stats?.impressions ?? 0 },
                  { label: "Opens", value: stats?.opens ?? 0 },
                  { label: "Store clicks", value: stats?.clicks ?? 0 },
                  { label: "Coupon copies", value: stats?.coupons ?? 0 },
                ].map((s) => {
                  const w = (stats?.impressions ?? 0) > 0 ? Math.max(2, Math.round((s.value / (stats?.impressions ?? 1)) * 100)) : 0;
                  return (
                    <div key={s.label}>
                      <div className="mb-1.5 flex items-center justify-between text-label">
                        <span className="text-ink-2">{s.label}</span>
                        <span className="font-semibold text-ink" style={{ fontVariantNumeric: "tabular-nums" }}>{fmt(s.value)}</span>
                      </div>
                      <div className="h-2 overflow-hidden rounded-full bg-surface-3">
                        <div className="h-full rounded-full" style={{ width: `${w}%`, background: C.accent }} />
                      </div>
                    </div>
                  );
                })}
              </div>
            </div>
          </div>

          <Link href="/brand/dashboard" className="text-label font-semibold text-accent hover:underline">← Back to all deals</Link>
        </div>
      )}
    </div>
  );
}
