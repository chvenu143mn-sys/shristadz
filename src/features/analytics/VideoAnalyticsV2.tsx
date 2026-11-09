"use client";

import { colors as C } from "@/design-system";
import type { VideoAnalytics } from "./VideoAnalyticsView";

function fmt(n: number): string {
  if (n >= 1_000_000) return `${(n / 1_000_000).toFixed(1)}M`;
  if (n >= 1_000) return `${(n / 1_000).toFixed(1)}k`;
  return String(n);
}

function fmtWatch(sec: number): string {
  if (sec >= 3600) {
    const h = Math.floor(sec / 3600);
    const m = Math.round((sec % 3600) / 60);
    return m > 0 ? `${h}h ${m}m` : `${h}h`;
  }
  if (sec >= 60) {
    const m = Math.floor(sec / 60);
    const s = sec % 60;
    return s > 0 ? `${m}m ${s}s` : `${m}m`;
  }
  return `${sec}s`;
}

function pct(n: number, d: number): string {
  if (!d) return "—";
  return `${((n / d) * 100).toFixed(1)}%`;
}

const SRC_LABELS: Record<string, string> = {
  feed: "Feed", search: "Search", watch: "Video page", profile: "Profile",
  discover: "Discover", home: "Home", external: "External sites", direct: "Direct",
  other: "Other", unknown: "Unclassified",
};
const CH_LABELS: Record<string, string> = {
  device: "Device share sheet", copy: "Copy link", other: "Other", unknown: "Unclassified",
};

function Kpi({ label, value, sub }: { label: string; value: string; sub?: string }) {
  return (
    <div className="rounded-rmd border border-line bg-surface p-4">
      <div className="text-caption font-medium text-ink-3">{label}</div>
      <div className="mt-1.5 text-[22px] font-bold leading-none tracking-tight text-ink" style={{ fontVariantNumeric: "tabular-nums" }}>{value}</div>
      {sub ? <div className="mt-1.5 text-micro text-ink-4">{sub}</div> : null}
    </div>
  );
}

export function VideoAnalyticsV2({ analytics }: { analytics: VideoAnalytics }) {
  const v = analytics.video;
  const eng = analytics.likes + analytics.saves + analytics.shares + analytics.comments;
  const avgWatch = analytics.uniqueViewers > 0 ? Math.round(analytics.watchSec / analytics.uniqueViewers) : 0;
  const totalSources = analytics.sources.reduce((s, r) => s + r.views, 0);
  const totalChannels = analytics.shareChannels.reduce((s, r) => s + r.shares, 0);
  const retention = analytics.retention.curve ?? [];
  const retentionMax = Math.max(1, ...retention);

  return (
    <div className="flex flex-col gap-5">
      <div className="flex items-center gap-4 rounded-rmd border border-line bg-surface p-4">
        <div className="h-14 w-14 rounded-[10px] border border-line" style={{ background: `linear-gradient(135deg, ${C.surface3}, ${C.surface})` }} />
        <div className="min-w-0">
          <div className="truncate text-body font-bold text-ink">{v.title || "Untitled video"}</div>
          <div className="mt-1 text-caption text-ink-4">
            Posted {new Date(v.createdAt).toLocaleDateString("en-IN", { day: "numeric", month: "short", year: "numeric" })} · {v.contentType ?? "video"} · since publish
          </div>
        </div>
      </div>

      <div className="grid grid-flow-col auto-cols-[150px] gap-3 overflow-x-auto pb-1 md:grid-flow-row md:auto-cols-auto md:grid-cols-4 md:overflow-visible md:pb-0">
        <Kpi label="Views" value={fmt(analytics.views)} sub={`${fmt(analytics.uniqueViewers)} unique`} />
        <Kpi label="Avg watch time" value={fmtWatch(avgWatch)} sub={pct(avgWatch, v.duration || 1) !== "—" ? `${pct(avgWatch, v.duration || 1)} of video` : undefined} />
        <Kpi label="Completion" value={`${Math.round(analytics.retention.avgPercent)}%`} sub={`${fmt(analytics.retention.completedCount)} reached 90%`} />
        <Kpi label="Engagements" value={fmt(eng)} sub={pct(eng, analytics.views)} />
        <Kpi label="Product opens" value={fmt(analytics.productOpens)} sub={pct(analytics.productOpens, analytics.views)} />
        <Kpi label="Store clicks" value={fmt(analytics.storeClicks)} sub={`${fmt(analytics.impressions)} impressions`} />
        <Kpi label="Coupon copies" value={fmt(analytics.couponCopies)} />
        <Kpi label="Follows gained" value={fmt(analytics.followsGained)} />
      </div>

      <div className="grid grid-cols-1 gap-5 lg:grid-cols-[1.6fr_1fr]">
        <div className="rounded-rmd border border-line bg-surface p-5">
          <div className="mb-4 flex items-center justify-between">
            <h3 className="text-body font-semibold text-ink">Audience retention</h3>
            <span className="text-caption text-ink-4">watched 90% · {Math.round(analytics.retention.avgPercent)}%</span>
          </div>
          {retention.length >= 2 ? (
            <>
              <svg viewBox="0 0 560 150" width="100%" style={{ display: "block" }}>
                <g stroke={C.line} strokeWidth={1}>
                  <line x1="0" y1="50" x2="560" y2="50" /><line x1="0" y1="100" x2="560" y2="100" />
                </g>
                <polyline
                  points={retention.map((c, i) => `${(i / (retention.length - 1)) * 560},${140 - (c / retentionMax) * 118}`).join(" ")}
                  fill="none"
                  stroke={C.accent}
                  strokeWidth={2.5}
                  strokeLinecap="round"
                  strokeLinejoin="round"
                />
              </svg>
              <div className="mt-1 flex justify-between text-micro text-ink-4">
                <span>0s</span><span>{Math.round((v.duration || 1) / 4)}s</span><span>{Math.round((v.duration || 1) / 2)}s</span><span>{Math.round(((v.duration || 1) * 3) / 4)}s</span><span>{v.duration}s</span>
              </div>
            </>
          ) : (
            <p className="text-caption text-ink-4">Not enough watch data yet.</p>
          )}
        </div>

        <div className="rounded-rmd border border-line bg-surface p-5">
          <h3 className="mb-4 text-body font-semibold text-ink">From view to click</h3>
          <div className="flex flex-col gap-4">
            {[
              { label: "Views", value: analytics.funnel.views },
              { label: "Engagements", value: analytics.funnel.engagements },
              { label: "Product opens", value: analytics.funnel.productOpens },
              { label: "Store clicks", value: analytics.funnel.storeClicks },
            ].map((s) => {
              const w = analytics.funnel.views > 0 ? Math.max(2, Math.round((s.value / analytics.funnel.views) * 100)) : 0;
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
          {analytics.vsAverage?.avgViews ? (
            <div className="mt-4 border-t border-line pt-3 text-caption text-ink-4">
              vs your average: {fmt(analytics.vsAverage.avgViews)} views · save rate {analytics.vsAverage.avgSaveRate}% · store CTR {analytics.vsAverage.avgStoreCtr}%
            </div>
          ) : null}
        </div>
      </div>

      <div className="grid grid-cols-1 gap-5 lg:grid-cols-2">
        <div className="rounded-rmd border border-line bg-surface p-5">
          <h3 className="mb-4 text-body font-semibold text-ink">Where views came from</h3>
          {analytics.sources.length === 0 ? (
            <p className="text-caption text-ink-4">No traffic recorded yet.</p>
          ) : (
            <div className="flex flex-col gap-4">
              {analytics.sources.map((s) => {
                const p = totalSources > 0 ? Math.round((s.views / totalSources) * 100) : 0;
                return (
                  <div key={s.source}>
                    <div className="mb-1.5 flex items-center justify-between text-label">
                      <span className="text-ink-2">{SRC_LABELS[s.source] ?? s.source}</span>
                      <span className="text-ink-4">{fmt(s.views)} · {p}%</span>
                    </div>
                    <div className="h-2 overflow-hidden rounded-full bg-surface-3">
                      <div className="h-full rounded-full" style={{ width: `${p}%`, background: C.accent }} />
                    </div>
                  </div>
                );
              })}
            </div>
          )}
          <div className="mt-5 border-t border-line pt-4 text-label font-semibold text-ink">Shared via</div>
          {analytics.shareChannels.length === 0 ? (
            <p className="mt-2 text-caption text-ink-4">No shares recorded.</p>
          ) : (
            <div className="mt-3 flex flex-col gap-4">
              {analytics.shareChannels.map((c) => {
                const p = totalChannels > 0 ? Math.round((c.shares / totalChannels) * 100) : 0;
                return (
                  <div key={c.channel}>
                    <div className="mb-1.5 flex items-center justify-between text-label">
                      <span className="text-ink-2">{CH_LABELS[c.channel] ?? c.channel}</span>
                      <span className="text-ink-4">{fmt(c.shares)} · {p}%</span>
                    </div>
                    <div className="h-2 overflow-hidden rounded-full bg-surface-3">
                      <div className="h-full rounded-full" style={{ width: `${p}%`, background: C.accent }} />
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </div>

        <div className="rounded-rmd border border-line bg-surface">
          <h3 className="border-b border-line px-5 py-4 text-body font-semibold text-ink">Products in video</h3>
          {analytics.products.length === 0 ? (
            <p className="px-5 py-6 text-caption text-ink-4">No products linked to this video.</p>
          ) : (
            <div className="flex flex-col">
              {analytics.products.map((p) => (
                <div key={p.id} className="flex items-center gap-3 border-b border-line/50 px-5 py-3.5 last:border-0">
                  <div className="h-9 w-9 rounded-lg border border-line" style={{ background: `linear-gradient(135deg, ${C.surface3}, ${C.surface})` }} />
                  <div className="min-w-0 flex-1">
                    <div className="truncate text-label font-semibold text-ink">{p.title ?? "Untitled product"}</div>
                    <div className="mt-0.5 text-caption text-ink-4">
                      {fmt(p.impressions)} impressions · {fmt(p.clicks)} clicks · {fmt(p.couponCopies)} coupons
                    </div>
                  </div>
                  <div className="text-right text-label font-bold text-ink">{pct(p.clicks, p.impressions)}</div>
                </div>
              ))}
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
