"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import {
  BarChart3,
  ChevronRight,
  Clock,
  Copy,
  Download,
  Eye,
  Heart,
  Minus,
  MousePointerClick,
  Percent,
  RefreshCw,
  Store,
  Target,
  Timer,
  TrendingDown,
  TrendingUp,
  UserPlus,
  Users,
  Video,
  X,
} from "lucide-react";
import type { Delta } from "@/lib/analytics/derive";
import type { FullAnalytics } from "@/lib/analytics/payload";
import { RANGE_IDS, type RangeId } from "@/lib/analytics/range";
import { fillIstDaySeries } from "@/lib/analytics/series";
import { DeltaSpan, InlineEmpty } from "./parts/AnalyticsStates";
import { colors as C } from "@/design-system";
import { AllVideos } from "./AllVideos";
import "./workspace.css";

type DayRow = FullAnalytics["daily"][number];

const RANGE_BUTTONS: Array<{ id: RangeId; label: string }> = [
  { id: "today", label: "Today" },
  { id: "d7", label: "7 days" },
  { id: "d28", label: "28 days" },
  { id: "d30", label: "30 days" },
  { id: "d90", label: "90 days" },
  { id: "this-month", label: "This month" },
  { id: "last-month", label: "Last month" },
];

const CHART_METRICS = [
  { key: "views", label: "Views" },
  { key: "watchSec", label: "Watch time" },
  { key: "engagements", label: "Engagements" },
  { key: "saves", label: "Saves" },
  { key: "shares", label: "Shares" },
  { key: "productOpens", label: "Product opens" },
  { key: "storeClicks", label: "Store clicks" },
  { key: "couponCopies", label: "Coupon copies" },
  { key: "follows", label: "Follows" },
] as const;
type ChartMetricKey = (typeof CHART_METRICS)[number]["key"];

const TOP_METRICS = [
  { key: "views", label: "Views" },
  { key: "watchSec", label: "Watch time" },
  { key: "completionPct", label: "Completion" },
  { key: "saves", label: "Saves" },
  { key: "storeClicks", label: "Store clicks" },
] as const;
type TopMetricKey = (typeof TOP_METRICS)[number]["key"];

const SOURCE_LABELS: Record<string, string> = {
  feed: "Feed",
  search: "Search",
  watch: "Video page",
  profile: "Profile",
  discover: "Discover",
  home: "Home",
  external: "External sites",
  direct: "Direct",
  other: "Other",
  unknown: "Unclassified",
};

const CHANNEL_LABELS: Record<string, string> = {
  device: "Device share sheet",
  copy: "Copy link",
  other: "Other",
  unknown: "Unclassified",
};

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

function pctOf(part: number, whole: number): number {
  return whole > 0 ? Math.round((100 * part) / whole * 10) / 10 : 0;
}

function shortDay(key: string): string {
  const t = Date.parse(`${key}T00:00:00Z`);
  if (!Number.isFinite(t)) return key;
  return new Date(t).toLocaleDateString("en-IN", { day: "numeric", month: "short" });
}

function fmtAgo(iso: string | null): string {
  if (!iso) return "No activity yet";
  const t = Date.parse(iso);
  if (!Number.isFinite(t)) return "No activity yet";
  const s = Math.max(0, Math.round((Date.now() - t) / 1000));
  if (s < 120) return "Updated just now";
  if (s < 3600) return `Updated ${Math.round(s / 60)}m ago`;
  if (s < 86_400) return `Updated ${Math.round(s / 3600)}h ago`;
  return `Updated ${Math.round(s / 86_400)}d ago`;
}

type Props = {
  quota: { used: number; limit: number; remaining: number };
  subscription: { plan: string; status: string };
};

function AnalyticsV1View({ quota, subscription }: Props) {
  const [rangeId, setRangeId] = useState<RangeId>("d30");
  const [data, setData] = useState<FullAnalytics | null>(null);
  const [status, setStatus] = useState<"loading" | "ready" | "error">("loading");
  const [metric, setMetric] = useState<ChartMetricKey>("views");
  const [topMetric, setTopMetric] = useState<TopMetricKey>("views");
  const [daySel, setDaySel] = useState<string | null>(null);

  const load = useCallback(async (signal?: AbortSignal) => {
    setStatus("loading");
    try {
      const res = await fetch(`/api/creator/analytics?range=${rangeId}`, { cache: "no-store", signal });
      if (signal?.aborted) return;
      if (!res.ok) throw new Error(`HTTP ${res.status}`);
      const json = (await res.json()) as { analytics: FullAnalytics };
      if (signal?.aborted) return;
      setData(json.analytics);
      setDaySel(null);
      setStatus("ready");
    } catch {
      if (signal?.aborted) return;
      setStatus("error");
    }
  }, [rangeId]);

  useEffect(() => {
    const controller = new AbortController();
    void load(controller.signal);
    return () => controller.abort();
  }, [load]);

  // Fill every IST day of the window; anchored at the range END so month
  // ranges (which do not end "today") still line up with their daily rows.
  const series = useMemo<DayRow[]>(() => {
    if (!data) return [];
    return fillIstDaySeries(data.daily, data.days, data.range.to);
  }, [data]);

  const totals = data?.totals;
  const mLabel = CHART_METRICS.find((m) => m.key === metric)?.label ?? "Views";
  const mFmt = (v: number) => (metric === "watchSec" ? fmtWatch(v) : fmt(v));
  const metricSum = series.reduce((s, d) => s + (d[metric] ?? 0), 0);
  const metricPeak = series.reduce((m, d) => Math.max(m, d[metric] ?? 0), 0);
  const peakDay = metricPeak > 0 ? series.find((d) => (d[metric] ?? 0) === metricPeak) : undefined;
  const selectedRow = daySel ? series.find((d) => d.day === daySel) : undefined;
  const totalSourceViews = data?.sources.reduce((sum, s) => sum + s.value, 0) ?? 0;
  const totalChannelShares = data?.shareChannels.reduce((sum, c) => sum + c.value, 0) ?? 0;
  const rangeText = data?.range.label ?? "Last 30 days";
  const noViews = totals ? totals.views === 0 : false;

  const kpis: Array<{
    label: string;
    icon: React.ReactNode;
    value: string;
    delta?: Delta;
    hint?: string;
  }> = totals
    ? [
        { label: "Views", icon: <Eye size={14} aria-hidden />, value: fmt(totals.views), delta: data?.deltas.views },
        { label: "Unique viewers", icon: <Users size={14} aria-hidden />, value: fmt(totals.uniqueViewers), delta: data?.deltas.uniqueViewers },
        { label: "Watch time", icon: <Clock size={14} aria-hidden />, value: fmtWatch(totals.watchSec), delta: data?.deltas.watchSec },
        { label: "Avg watch time", icon: <Timer size={14} aria-hidden />, value: fmtWatch(totals.avgWatchSec), delta: data?.deltas.avgWatchSec },
        { label: "Completion", icon: <Target size={14} aria-hidden />, value: `${data?.completionPct ?? 0}%`, delta: data?.deltas.completionPct },
        { label: "Engagements", icon: <Heart size={14} aria-hidden />, value: fmt(totals.engagements), delta: data?.deltas.engagements },
        { label: "Engagement rate", icon: <Percent size={14} aria-hidden />, value: `${totals.engagementRate}%`, delta: data?.deltas.engagementRate },
        { label: "Product opens", icon: <MousePointerClick size={14} aria-hidden />, value: fmt(totals.productOpens), delta: data?.deltas.productOpens },
        {
          label: "Product impressions",
          icon: <Eye size={14} aria-hidden />,
          value: fmt(totals.productImpressions),
          delta: data?.deltas.productImpressions,
          hint: totals.productImpressions === 0 ? "counted since 28 Sep 2026" : undefined,
        },
        {
          label: "Product CTR",
          icon: <Percent size={14} aria-hidden />,
          value: totals.productImpressions >= 10 ? `${totals.productCtr}%` : " - ",
          delta: totals.productImpressions >= 10 ? data?.deltas.productCtr : undefined,
          hint: totals.productImpressions > 0 && totals.productImpressions < 10 ? "needs 10 impressions" : undefined,
        },
        { label: "Store clicks", icon: <Store size={14} aria-hidden />, value: fmt(totals.storeClicks), delta: data?.deltas.storeClicks },
        { label: "Coupon copies", icon: <Copy size={14} aria-hidden />, value: fmt(totals.couponCopies ?? 0), delta: data?.deltas.couponCopies },
        { label: "Follows", icon: <UserPlus size={14} aria-hidden />, value: fmt(data?.target.follows ?? 0), delta: data?.deltas.follows },
        { label: "Profile visits", icon: <Users size={14} aria-hidden />, value: fmt(data?.target.profileVisits ?? 0), delta: data?.deltas.profileVisits },
        { label: "Videos published", icon: <Video size={14} aria-hidden />, value: fmt(data?.meta.videosPublished ?? 0), delta: data?.deltas.videosPublished },
        { label: "Uploads used", icon: <BarChart3 size={14} aria-hidden />, value: `${quota.used}/${quota.limit}` },
        { label: "Uploads left", icon: <BarChart3 size={14} aria-hidden />, value: String(quota.remaining) },
      ]
    : [];

  const engagement = totals
    ? [
        { label: "Likes", value: totals.likes, rate: pctOf(totals.likes, totals.views) },
        { label: "Comments", value: totals.comments, rate: pctOf(totals.comments, totals.views) },
        { label: "Saves", value: totals.saves, rate: pctOf(totals.saves, totals.views) },
        { label: "Shares", value: totals.shares, rate: pctOf(totals.shares, totals.views) },
      ]
    : [];

  const funnelSteps = data
    ? [
        { label: "Views", value: data.funnel.views, rate: null as number | null },
        { label: "Engagements", value: data.funnel.engagements, rate: data.funnel.rateEngagements },
        { label: "Product opens", value: data.funnel.productOpens, rate: data.funnel.rateProductOpens },
        { label: "Store clicks", value: data.funnel.storeClicks, rate: data.funnel.rateStoreClicks },
      ]
    : [];

  const topSorted = useMemo(() => {
    if (!data) return [];
    const val = (v: (typeof data.top)[number]): number => {
      if (topMetric === "completionPct") return v.completionPct;
      return v[topMetric] ?? 0;
    };
    return [...data.top].sort((a, b) => val(b) - val(a));
  }, [data, topMetric]);
  const topMetricMax = topSorted.length > 0 ? topSorted[0][topMetric === "completionPct" ? "completionPct" : topMetric] ?? 0 : 0;
  const topMetricFmt = (v: number) =>
    topMetric === "watchSec" ? fmtWatch(v) : topMetric === "completionPct" ? `${v}%` : fmt(v);

  const viewerTotal = (data?.viewers.newViewers ?? 0) + (data?.viewers.returningViewers ?? 0);

  return (
    <div
      className={`wk-root${status === "loading" && data ? " wk-dim" : ""}`}
      aria-busy={status === "loading"}
    >
      <div className="wk-head">
        <div>
          <h2 className="wk-title" style={{ fontSize: 28, fontWeight: 750, letterSpacing: "-0.02em", color: C.ink }}>Analytics</h2>
          <p className="wk-caption">{rangeText}</p>
        </div>
        <div className="wk-headTools">
          <span className="wk-fresh">{fmtAgo(data?.freshness ?? null)}</span>
          <a
            className="wk-btn wk-btnGhost"
            href={`/api/creator/analytics/export?range=${rangeId}`}
          >
            <Download size={14} aria-hidden />
            CSV
          </a>
        </div>
      </div>

      <div className="wk-seg wk-segWrap" role="group" aria-label="Date range">
        {RANGE_BUTTONS.map((r) => (
          <button
            key={r.id}
            type="button"
            className="wk-segBtn"
            aria-pressed={rangeId === r.id}
            onClick={() => setRangeId(r.id)}
            disabled={!(RANGE_IDS as readonly string[]).includes(r.id)}
          >
            {r.label}
          </button>
        ))}
      </div>

      {status === "loading" && !data && (
        <div className="wk-skelWrap" aria-hidden>
          <div className="wk-skel" style={{ height: 106 }} />
          <div className="wk-skel" style={{ height: 238 }} />
          <div className="wk-skel" style={{ height: 148 }} />
        </div>
      )}

      {status === "error" && (
        <div className="wk-panel wk-state" role="alert">
          <RefreshCw size={22} className="wk-stateIcon" aria-hidden />
          <p className="wk-stateTitle">Couldn&apos;t load analytics</p>
          <p className="wk-stateText">Check your connection and try again  -  your numbers are safe.</p>
          <button type="button" onClick={() => void load()} className="wk-btn">
            <RefreshCw size={15} aria-hidden />
            Try again
          </button>
        </div>
      )}

      {data && totals && status !== "error" && (
        <>
          <section className="wk-panel wk-in" aria-label="Key metrics">
            <div className="wk-kpis">
              {kpis.map((kpi) => (
                <div key={kpi.label} className="wk-kpi">
                  <div className="wk-kpiLabel">
                    {kpi.icon}
                    {kpi.label}
                  </div>
                  <div className="wk-kpiVal">{kpi.value}</div>
                  <DeltaSpan d={kpi.delta} />
                  {kpi.hint && <span className="wk-kpiHint">{kpi.hint}</span>}
                </div>
              ))}
            </div>
            <div className="wk-eng">
              {engagement.map((cell) => (
                <div key={cell.label} className="wk-engCell">
                  <div className="wk-engLabel">{cell.label}</div>
                  <div className="wk-engVal">{fmt(cell.value)}</div>
                  <div className="wk-engRate">{cell.rate}% of views</div>
                </div>
              ))}
            </div>
          </section>

          <section className="wk-panel" aria-label="Daily chart">
            <div className="wk-secHead">
              <h3 className="wk-secTitle">Daily {mLabel.toLowerCase()}</h3>
              <span className="wk-secMeta">{rangeText}</span>
            </div>
            <div className="wk-chart">
              <div className="wk-seg wk-segWrap wk-segSm" role="group" aria-label="Chart metric">
                {CHART_METRICS.map((m) => (
                  <button
                    key={m.key}
                    type="button"
                    className="wk-segBtn"
                    aria-pressed={metric === m.key}
                    onClick={() => setMetric(m.key)}
                  >
                    {m.label}
                  </button>
                ))}
              </div>
              {noViews && metric === "views" ? (
                <InlineEmpty
                  title="No views in this period"
                  body="Views appear here as soon as people watch your videos. Share one to get the first bars on this chart."
                />
              ) : (
                <>
                  <div
                    className="wk-plot"
                    role="img"
                    aria-label={`${mLabel} over ${data.days} days, peak of ${mFmt(metricPeak)}${
                      peakDay ? ` on ${shortDay(peakDay.day)}` : ""
                    }. Select a bar for its full day breakdown.`}
                  >
                    <div className="wk-axis" aria-hidden>
                      <div className="wk-axisLine" style={{ top: 0 }} />
                      <div className="wk-axisLine" style={{ top: "50%" }} />
                      <div className="wk-axisLine" style={{ bottom: 0 }} />
                    </div>
                    <div className="wk-bars">
                      {series.map((d) => {
                        const v = d[metric] ?? 0;
                        const selected = daySel === d.day;
                        return (
                          <button
                            key={d.day}
                            type="button"
                            className={`wk-barBtn${v === 0 ? " wk-barBtn--zero" : ""}${
                              selected ? " wk-barBtn--sel" : ""
                            }`}
                            style={{
                              height:
                                v === 0 || metricPeak === 0
                                  ? 3
                                  : `${Math.max(3, Math.round((v / metricPeak) * 100))}%`,
                            }}
                            aria-pressed={selected}
                            aria-label={`${shortDay(d.day)}: ${mFmt(v)}`}
                            onClick={() => setDaySel((p) => (p === d.day ? null : d.day))}
                          />
                        );
                      })}
                    </div>
                  </div>
                  <div className="wk-xrow" aria-hidden>
                    <span>{shortDay(series[0].day)}</span>
                    <span>{shortDay(series[Math.floor((series.length - 1) / 2)].day)}</span>
                    <span>{shortDay(series[series.length - 1].day)}</span>
                  </div>
                  {selectedRow && (
                    <div className="wk-dayDetail" role="status">
                      <span className="wk-dayDetailHead">
                        <span className="wk-dayDetailTitle">{shortDay(selectedRow.day)}</span>
                        <button
                          type="button"
                          className="wk-dayDetailClose"
                          onClick={() => setDaySel(null)}
                          aria-label="Close day detail"
                        >
                          <X size={14} aria-hidden />
                        </button>
                      </span>
                      <div className="wk-dayDetailGrid">
                        {CHART_METRICS.map((m) => (
                          <span key={m.key} className="wk-dayDetailItem">
                            <span className="wk-dayDetailLabel">{m.label}</span>
                            <span className="wk-dayDetailVal">
                              {m.key === "watchSec"
                                ? fmtWatch(selectedRow[m.key] ?? 0)
                                : fmt(selectedRow[m.key] ?? 0)}
                            </span>
                          </span>
                        ))}
                      </div>
                    </div>
                  )}
                  <div className="wk-sum">
                    <span className="wk-sumItem">
                      <span className="wk-sumLabel">Total {mLabel.toLowerCase()}</span>
                      <span className="wk-sumVal">{mFmt(metricSum)}</span>
                    </span>
                    <span className="wk-sumItem">
                      <span className="wk-sumLabel">Per day</span>
                      <span className="wk-sumVal">
                        {metric === "watchSec"
                          ? fmtWatch(Math.round(metricSum / data.days))
                          : fmt(Math.round(metricSum / data.days))}
                      </span>
                    </span>
                    <span className="wk-sumItem">
                      <span className="wk-sumLabel">Best day</span>
                      <span className="wk-sumVal">
                        {mFmt(metricPeak)}
                        {peakDay ? ` · ${shortDay(peakDay.day)}` : ""}
                      </span>
                    </span>
                  </div>
                </>
              )}
            </div>
          </section>

          <section className="wk-panel" aria-label="Conversion funnel">
            <div className="wk-secHead">
              <h3 className="wk-secTitle">From view to click</h3>
              <span className="wk-secMeta">{rangeText}</span>
            </div>
            {data.funnel.views === 0 ? (
              <InlineEmpty
                title="No views in this period"
                body="The funnel fills in as soon as someone watches one of your videos."
              />
            ) : (
              <div className="wk-funnel">
                {funnelSteps.map((s) => {
                  const w =
                    data.funnel.views > 0
                      ? Math.max(2, Math.round((s.value / data.funnel.views) * 100))
                      : 0;
                  return (
                    <div key={s.label} className="wk-funnelStep">
                      <span className="wk-funnelLabel">{s.label}</span>
                      <span className="wk-funnelTrack">
                        <span className="wk-funnelFill" style={{ transform: `scaleX(${w / 100})`, width: "100%" }} />
                      </span>
                      <span className="wk-funnelVal">{fmt(s.value)}</span>
                      <span className="wk-funnelRate">
                        {s.rate === null ? "baseline" : `${s.rate}% of previous`}
                      </span>
                    </div>
                  );
                })}
              </div>
            )}
          </section>

          <section className="wk-panel" aria-label="Products">
            <div className="wk-secHead">
              <h3 className="wk-secTitle">Products</h3>
              {data.products.length > 0 && (
                <span className="wk-secMeta">{data.products.length} linked</span>
              )}
            </div>
            {data.products.length === 0 ? (
              <InlineEmpty
                title="No products linked yet"
                body="Attach a product to a video to see impressions, product opens, store clicks and coupon copies here."
              />
            ) : (
              <div className="wk-tableWrap">
                <div className="wk-table" role="table" aria-label="Product performance">
                  <div className="wk-tr wk-trHead" role="row">
                    <span className="wk-td wk-tdName" role="columnheader">Product</span>
                    <span className="wk-td wk-tdNum" role="columnheader">Impressions</span>
                    <span className="wk-td wk-tdNum" role="columnheader">Product opens</span>
                    <span className="wk-td wk-tdNum" role="columnheader">Store clicks</span>
                    <span className="wk-td wk-tdNum" role="columnheader">Coupon copies</span>
                    <span className="wk-td wk-tdNum" role="columnheader">Product CTR</span>
                  </div>
                  {data.products.map((p) => (
                    <div className="wk-tr" role="row" key={p.id}>
                      <span className="wk-td wk-tdName" role="cell">{p.title}</span>
                      <span className="wk-td wk-tdNum" role="cell">{fmt(p.impressions)}</span>
                      <span className="wk-td wk-tdNum" role="cell">{fmt(p.opens)}</span>
                      <span className="wk-td wk-tdNum" role="cell">{fmt(p.storeClicks)}</span>
                      <span className="wk-td wk-tdNum" role="cell">{fmt(p.couponCopies ?? 0)}</span>
                      <span className="wk-td wk-tdNum" role="cell">
                        {p.impressions >= 10 ? `${pctOf(p.storeClicks, p.impressions)}%` : " - "}
                      </span>
                    </div>
                  ))}
                </div>
              </div>
            )}
          </section>

          <section className="wk-panel" aria-label="Discovery">
            <div className="wk-secHead">
              <h3 className="wk-secTitle">Where views came from</h3>
            </div>
            {data.sources.length === 0 ? (
              <InlineEmpty
                title="No traffic recorded"
                body="Traffic sources fill in as your videos get watched from the feed, search and shares."
              />
            ) : (
              <div className="wk-src">
                {data.sources.map((s) => {
                  const pct = totalSourceViews > 0 ? Math.round((s.value / totalSourceViews) * 100) : 0;
                  return (
                    <div key={s.label}>
                      <div className="wk-srcTop">
                        <span className="wk-srcName">{SOURCE_LABELS[s.label] ?? s.label}</span>
                        <span className="wk-srcVal">
                          {fmt(s.value)} views · {pct}%
                        </span>
                      </div>
                      <div className="wk-srcTrack">
                        <div className="wk-srcFill" style={{ transform: `scaleX(${pct / 100})`, width: "100%" }} />
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
            <div className="wk-subHead">Shared via</div>
            {data.shareChannels.length === 0 ? (
              <p className="wk-emptyLine">No shares recorded in this period.</p>
            ) : (
              <div className="wk-src wk-srcLast">
                {data.shareChannels.map((c) => {
                  const pct =
                    totalChannelShares > 0 ? Math.round((c.value / totalChannelShares) * 100) : 0;
                  return (
                    <div key={c.label}>
                      <div className="wk-srcTop">
                        <span className="wk-srcName">{CHANNEL_LABELS[c.label] ?? c.label}</span>
                        <span className="wk-srcVal">
                          {fmt(c.value)} shares · {pct}%
                        </span>
                      </div>
                      <div className="wk-srcTrack">
                        <div className="wk-srcFill" style={{ transform: `scaleX(${pct / 100})`, width: "100%" }} />
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </section>

          <section className="wk-panel" aria-label="Top videos">
            <div className="wk-secHead">
              <h3 className="wk-secTitle">Top videos</h3>
              {data.completion.current.viewers > 0 && (
                <span className="wk-secMeta">
                  {data.completionPct}% reach 90% ({fmt(data.completion.current.viewers)} viewers)
                </span>
              )}
            </div>
            <div className="wk-secHead wk-secHeadPad">
              <div className="wk-seg wk-segWrap wk-segSm" role="group" aria-label="Rank videos by">
                {TOP_METRICS.map((m) => (
                  <button
                    key={m.key}
                    type="button"
                    className="wk-segBtn"
                    aria-pressed={topMetric === m.key}
                    onClick={() => setTopMetric(m.key)}
                  >
                    {m.label}
                  </button>
                ))}
              </div>
            </div>
            {topSorted.length === 0 ? (
              <InlineEmpty
                title="No video views yet"
                body="Once people start watching, your videos rank here by views, watch time, completion and more."
              />
            ) : (
              <div className="wk-list">
                {topSorted.map((v, i) => {
                  const raw =
                    topMetric === "completionPct" ? v.completionPct : v[topMetric] ?? 0;
                  return (
                    <a
                      key={v.videoId}
                      className="wk-tv"
                      href={`/settings/media/${v.videoId}/analytics`}
                    >
                      <span className="wk-tvRank">{i + 1}</span>
                      <span className="wk-tvBody">
                        <span className="wk-tvTitle">{v.title || "Untitled video"}</span>
                        <span className="wk-tvTrack">
                          <span
                            className="wk-tvFill"
                            style={{
                              width: `${(
                                topMetricMax > 0 ? Math.max(3, Math.round((raw / topMetricMax) * 100)) : 0
                              )}%`,
                            }}
                          />
                        </span>
                      </span>
                      <span className="wk-tvStats">{topMetricFmt(raw)}</span>
                      <ChevronRight size={16} className="wk-tvChev" aria-hidden />
                    </a>
                  );
                })}
              </div>
            )}
          </section>

          <section className="wk-panel" aria-label="Audience">
            <div className="wk-secHead">
              <h3 className="wk-secTitle">Your audience</h3>
            </div>
            <div className="wk-src">
              {[
                { label: "New viewers", n: data.viewers.newViewers },
                { label: "Returning viewers", n: data.viewers.returningViewers },
              ].map((row) => {
                const pct = viewerTotal > 0 ? Math.round((row.n / viewerTotal) * 100) : 0;
                return (
                  <div key={row.label}>
                    <div className="wk-srcTop">
                      <span className="wk-srcName">{row.label}</span>
                      <span className="wk-srcVal">
                        {fmt(row.n)} · {pct}%
                      </span>
                    </div>
                    <div className="wk-srcTrack">
                      <div className="wk-srcFill" style={{ transform: `scaleX(${pct / 100})`, width: "100%" }} />
                    </div>
                  </div>
                );
              })}
            </div>
            <p className="wk-audFoot">
              {data.target.profileToFollowRate}% of profile visitors followed you ·{" "}
              {fmt(data.target.profileVisits)} profile visits · {fmt(data.target.follows)} follows
            </p>
          </section>

          {data.insights.length > 0 && (
            <section className="wk-panel" aria-label="Insights">
              <div className="wk-secHead">
                <h3 className="wk-secTitle">Worth knowing</h3>
              </div>
              <div className="wk-ins">
                {data.insights.map((ins) => (
                  <div key={ins.id} className={`wk-insight wk-insight--${ins.tone}`}>
                    <span className="wk-insightIcon" aria-hidden>
                      {ins.tone === "up" ? (
                        <TrendingUp size={16} />
                      ) : ins.tone === "down" ? (
                        <TrendingDown size={16} />
                      ) : (
                        <Minus size={16} />
                      )}
                    </span>
                    <span className="wk-insightBody">
                      <span className="wk-insightTitle">{ins.title}</span>
                      <span className="wk-insightText">{ins.body}</span>
                    </span>
                  </div>
                ))}
              </div>
            </section>
          )}

          <section className="wk-panel" aria-label="Account health">
            <div className="wk-secHead">
              <h3 className="wk-secTitle">Account health</h3>
            </div>
            <div className="wk-health">
              <div className="wk-healthGrid">
                <span className="wk-healthItem">
                  <span className="wk-healthLabel">Plan</span>
                  <span className="wk-healthVal">
                    {subscription.plan} · {subscription.status}
                  </span>
                </span>
                <span className="wk-healthItem">
                  <span className="wk-healthLabel">Uploads this month</span>
                  <span className="wk-healthVal">
                    {quota.used} of {quota.limit}
                  </span>
                </span>
                <span className="wk-healthItem">
                  <span className="wk-healthLabel">Remaining</span>
                  <span className="wk-healthVal">{quota.remaining}</span>
                </span>
              </div>
              {quota.remaining === 0 && (
                <p className="wk-healthNote">
                  You&apos;ve used every upload on your plan this month  -  the counter resets on
                  your renewal date.
                </p>
              )}
              <div className="wk-healthActions">
                <a className="wk-btn" href="/settings/billing">
                  Manage plan
                </a>
                <a className="wk-btn" href="/upload">
                  Upload a video
                </a>
              </div>
            </div>
          </section>

          <details className="wk-defs">
            <summary className="wk-defsSum">Metric definitions</summary>
            <dl className="wk-defsList">
              <dt>View</dt>
              <dd>One per signed-in viewer session per video  -  a feed slide watched past the visible threshold, or a video page load. Anonymous views count toward totals but not unique viewers.</dd>
              <dt>Unique viewers</dt>
              <dd>Distinct signed-in accounts that watched. Anonymous viewers are excluded.</dd>
              <dt>Watch time</dt>
              <dd>Summed from 10-second playback heartbeats while a video is actively playing. Heartbeats are credited only for time actually played.</dd>
              <dt>Avg watch time</dt>
              <dd>Watch time divided by unique viewers.</dd>
              <dt>Completion</dt>
              <dd>Share of viewers who reached 90% of the video within this period.</dd>
              <dt>Engagements</dt>
              <dd>Likes + comments + saves + shares.</dd>
              <dt>Engagement rate</dt>
              <dd>Engagements divided by views.</dd>
              <dt>Product impression</dt>
              <dd>A product card was visible in the dock or rail. Counted since 28 Sep 2026.</dd>
              <dt>Product open</dt>
              <dd>A shopper tapped a product card to open its details.</dd>
              <dt>Product CTR</dt>
              <dd>Store clicks divided by product impressions. Shown once a product has at least 10 impressions, so tiny samples never produce misleading percentages.</dd>
              <dt>Store clicks</dt>
              <dd>Outbound taps that open the store or website  -  the money-relevant click. The same number appears on every product card.</dd>
              <dt>Coupon copies</dt>
              <dd>Shoppers who copied your coupon code, counted wherever the code appears (feed, product sheet, product page).</dd>
              <dt>Profile visit</dt>
              <dd>Someone opened your profile page. Your own visits never count.</dd>
              <dt>Data range</dt>
              <dd>Analytics begin 28 Sep 2026  -  earlier history was not tracked. New metrics (watch time, impressions, profile visits, follows) fill in from that date forward.</dd>
            </dl>
          </details>
        </>
      )}
    </div>
  );
}

function DeltaChip({ d }: { d?: Delta }) {
  if (!d) return <span className="text-micro text-ink-4">—</span>;
  if (d.dir === "up") {
    const pct = d.pct !== null ? `${d.pct}%` : "new";
    return <span className="text-micro font-semibold" style={{ color: C.success }}>▲ {pct}</span>;
  }
  if (d.dir === "down") {
    return <span className="text-micro font-semibold" style={{ color: C.error }}>▼ {d.pct ?? 0}%</span>;
  }
  return <span className="text-micro text-ink-4">no change</span>;
}

function Seg<T extends string>({
  options,
  value,
  onChange,
  sm,
}: {
  options: Array<{ id: T; label: string }>;
  value: T;
  onChange: (v: T) => void;
  sm?: boolean;
}) {
  return (
    <div className="inline-flex items-center gap-0.5 rounded-rmd border border-line bg-surface-2 p-1">
      {options.map((o) => (
        <button
          key={o.id}
          type="button"
          onClick={() => onChange(o.id)}
          aria-pressed={value === o.id}
          className={`rounded-rmd font-semibold transition-colors ${
            sm ? "px-2.5 py-1 text-micro" : "px-3 py-1.5 text-label"
          } ${value === o.id ? "" : "text-ink-3 hover:text-ink"}`}
          style={value === o.id ? { background: C.ink, color: C.bg } : undefined}
        >
          {o.label}
        </button>
      ))}
    </div>
  );
}

function Card({ title, meta, children, className = "" }: { title: string; meta?: string; children: React.ReactNode; className?: string }) {
  return (
    <section className={`rounded-rmd border border-line bg-surface ${className}`}>
      <div className="flex items-center justify-between px-5 pt-4">
        <h3 className="text-body font-semibold text-ink">{title}</h3>
        {meta ? <span className="text-caption text-ink-4">{meta}</span> : null}
      </div>
      <div className="p-5">{children}</div>
    </section>
  );
}

function AnalyticsV2View({ quota, subscription }: Props) {
  const [rangeId, setRangeId] = useState<RangeId>("d30");
  const [data, setData] = useState<FullAnalytics | null>(null);
  const [status, setStatus] = useState<"loading" | "ready" | "error">("loading");
  const [metric, setMetric] = useState<ChartMetricKey>("views");
  const [topMetric, setTopMetric] = useState<TopMetricKey>("views");
  const [daySel, setDaySel] = useState<string | null>(null);
  const [section, setSection] = useState<"overview" | "videos">("overview");
  const [insights, setInsights] = useState<{
    last24h: { views: number; engagements: number; opens: number; clicks: number };
    dailyFollows: Array<{ day: string; follows: number }>;
    hourlyViews: Array<{ hour: number; views: number }>;
  } | null>(null);

  const load = useCallback(async (signal?: AbortSignal) => {
    setStatus("loading");
    try {
      const [mainRes, insightsRes] = await Promise.all([
        fetch(`/api/creator/analytics?range=${rangeId}`, { cache: "no-store", signal }),
        fetch(`/api/creator/analytics/insights?range=${rangeId}`, { cache: "no-store", signal }),
      ]);
      if (signal?.aborted) return;
      if (!mainRes.ok) throw new Error(`HTTP ${mainRes.status}`);
      const json = (await mainRes.json()) as { analytics: FullAnalytics };
      if (signal?.aborted) return;
      setData(json.analytics);
      if (insightsRes.ok) {
        const ij = (await insightsRes.json()) as { insights: typeof insights };
        if (signal?.aborted) return;
        setInsights(ij.insights);
      }
      setDaySel(null);
      setStatus("ready");
    } catch {
      if (signal?.aborted) return;
      setStatus("error");
    }
  }, [rangeId]);

  useEffect(() => {
    const controller = new AbortController();
    void load(controller.signal);
    return () => controller.abort();
  }, [load]);

  const series = useMemo<DayRow[]>(() => {
    if (!data) return [];
    return fillIstDaySeries(data.daily, data.days, data.range.to);
  }, [data]);

  const totals = data?.totals;
  const mLabel = CHART_METRICS.find((m) => m.key === metric)?.label ?? "Views";
  const mFmt = (v: number) => (metric === "watchSec" ? fmtWatch(v) : fmt(v));
  const metricSum = series.reduce((s, d) => s + (d[metric] ?? 0), 0);
  const metricPeak = series.reduce((m, d) => Math.max(m, d[metric] ?? 0), 0);
  const peakDay = metricPeak > 0 ? series.find((d) => (d[metric] ?? 0) === metricPeak) : undefined;
  const selectedRow = daySel ? series.find((d) => d.day === daySel) : undefined;
  const totalSourceViews = data?.sources.reduce((sum, s) => sum + s.value, 0) ?? 0;
  const totalChannelShares = data?.shareChannels.reduce((sum, c) => sum + c.value, 0) ?? 0;
  const rangeText = data?.range.label ?? "Last 30 days";
  const noViews = totals ? totals.views === 0 : false;

  const kpis: Array<{ label: string; icon: React.ReactNode; value: string; delta?: Delta; hint?: string }> = totals
    ? [
        { label: "Views", icon: <Eye size={14} />, value: fmt(totals.views), delta: data?.deltas.views },
        { label: "Unique viewers", icon: <Users size={14} />, value: fmt(totals.uniqueViewers), delta: data?.deltas.uniqueViewers },
        { label: "Watch time", icon: <Clock size={14} />, value: fmtWatch(totals.watchSec), delta: data?.deltas.watchSec },
        { label: "Avg watch time", icon: <Timer size={14} />, value: fmtWatch(totals.avgWatchSec), delta: data?.deltas.avgWatchSec },
        { label: "Completion", icon: <Target size={14} />, value: `${data?.completionPct ?? 0}%`, delta: data?.deltas.completionPct },
        { label: "Engagements", icon: <Heart size={14} />, value: fmt(totals.engagements), delta: data?.deltas.engagements },
        { label: "Engagement rate", icon: <Percent size={14} />, value: `${totals.engagementRate}%`, delta: data?.deltas.engagementRate },
        { label: "Product opens", icon: <MousePointerClick size={14} />, value: fmt(totals.productOpens), delta: data?.deltas.productOpens },
        { label: "Product impressions", icon: <Eye size={14} />, value: fmt(totals.productImpressions), delta: data?.deltas.productImpressions, hint: totals.productImpressions === 0 ? "counted since 28 Sep 2026" : undefined },
        { label: "Product CTR", icon: <Percent size={14} />, value: totals.productImpressions >= 10 ? `${totals.productCtr}%` : "—", delta: totals.productImpressions >= 10 ? data?.deltas.productCtr : undefined, hint: totals.productImpressions > 0 && totals.productImpressions < 10 ? "needs 10 impressions" : undefined },
        { label: "Store clicks", icon: <Store size={14} />, value: fmt(totals.storeClicks), delta: data?.deltas.storeClicks },
        { label: "Coupon copies", icon: <Copy size={14} />, value: fmt(totals.couponCopies ?? 0), delta: data?.deltas.couponCopies },
        { label: "Follows", icon: <UserPlus size={14} />, value: fmt(data?.target.follows ?? 0), delta: data?.deltas.follows },
        { label: "Profile visits", icon: <Users size={14} />, value: fmt(data?.target.profileVisits ?? 0), delta: data?.deltas.profileVisits },
        { label: "Videos published", icon: <Video size={14} />, value: fmt(data?.meta.videosPublished ?? 0), delta: data?.deltas.videosPublished },
        { label: "Uploads used", icon: <BarChart3 size={14} />, value: `${quota.used}/${quota.limit}` },
        { label: "Uploads left", icon: <BarChart3 size={14} />, value: String(quota.remaining) },
      ]
    : [];

  const engagement = totals
    ? [
        { label: "Likes", value: totals.likes, rate: pctOf(totals.likes, totals.views) },
        { label: "Comments", value: totals.comments, rate: pctOf(totals.comments, totals.views) },
        { label: "Saves", value: totals.saves, rate: pctOf(totals.saves, totals.views) },
        { label: "Shares", value: totals.shares, rate: pctOf(totals.shares, totals.views) },
      ]
    : [];

  const funnelSteps = data
    ? [
        { label: "Views", value: data.funnel.views, rate: null as number | null },
        { label: "Engagements", value: data.funnel.engagements, rate: data.funnel.rateEngagements },
        { label: "Product opens", value: data.funnel.productOpens, rate: data.funnel.rateProductOpens },
        { label: "Store clicks", value: data.funnel.storeClicks, rate: data.funnel.rateStoreClicks },
      ]
    : [];

  const topSorted = useMemo(() => {
    if (!data) return [];
    const val = (v: (typeof data.top)[number]): number => {
      if (topMetric === "completionPct") return v.completionPct;
      return v[topMetric] ?? 0;
    };
    return [...data.top].sort((a, b) => val(b) - val(a));
  }, [data, topMetric]);
  const topMetricMax = topSorted.length > 0 ? topSorted[0][topMetric === "completionPct" ? "completionPct" : topMetric] ?? 0 : 0;
  const topMetricFmt = (v: number) => (topMetric === "watchSec" ? fmtWatch(v) : topMetric === "completionPct" ? `${v}%` : fmt(v));

  const viewerTotal = (data?.viewers.newViewers ?? 0) + (data?.viewers.returningViewers ?? 0);

  if (section === "videos" && data) {
    return (
      <div className="flex flex-col gap-5" aria-busy={status === "loading"}>
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h2 className="text-[28px] font-bold tracking-tight text-ink">Analytics</h2>
            <p className="mt-1 text-label text-ink-3">{data.range.label}</p>
          </div>
          <a
            className="inline-flex items-center gap-1.5 rounded-rmd border border-line-strong px-3.5 py-2 text-label font-semibold text-ink-2 hover:text-ink"
            href={`/api/creator/analytics/export?range=${rangeId}`}
          >
            <Download size={14} /> CSV
          </a>
        </div>
        <div className="overflow-x-auto pb-1">
          <Seg options={RANGE_BUTTONS} value={rangeId} onChange={(v) => setRangeId(v)} />
        </div>
        <div className="flex items-center gap-1 border-b border-line pb-3">
          {(["overview", "videos"] as const).map((s) => (
            <button
              key={s}
              type="button"
              onClick={() => setSection(s)}
              className={`rounded-rmd px-3.5 py-1.5 text-label font-semibold transition-colors ${
                section === s ? "" : "text-ink-3 hover:text-ink"
              }`}
              style={section === s ? { background: C.accentSoft, color: C.accent } : undefined}
            >
              {s === "overview" ? "Overview" : "All videos"}
            </button>
          ))}
        </div>
        <AllVideos data={data} />
      </div>
    );
  }

  return (
    <div className="flex flex-col gap-5" aria-busy={status === "loading"}>
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 className="text-[28px] font-bold tracking-tight text-ink">Analytics</h2>
          <p className="mt-1 text-label text-ink-3">{rangeText}</p>
        </div>
        <div className="flex items-center gap-3">
          <span className="hidden text-caption text-ink-4 sm:inline">{fmtAgo(data?.freshness ?? null)}</span>
          <a
            className="inline-flex items-center gap-1.5 rounded-rmd border border-line-strong px-3.5 py-2 text-label font-semibold text-ink-2 hover:text-ink"
            href={`/api/creator/analytics/export?range=${rangeId}`}
          >
            <Download size={14} /> CSV
          </a>
        </div>
      </div>

      <div className="overflow-x-auto pb-1">
        <Seg options={RANGE_BUTTONS} value={rangeId} onChange={(v) => setRangeId(v)} />
      </div>

      <div className="flex items-center gap-1 border-b border-line pb-3">
        {(["overview", "videos"] as const).map((s) => (
          <button
            key={s}
            type="button"
            onClick={() => setSection(s)}
            className={`rounded-rmd px-3.5 py-1.5 text-label font-semibold transition-colors ${
              section === s ? "" : "text-ink-3 hover:text-ink"
            }`}
            style={section === s ? { background: C.accentSoft, color: C.accent } : undefined}
          >
            {s === "overview" ? "Overview" : "All videos"}
          </button>
        ))}
      </div>

      {status === "loading" && !data && (
        <div className="flex flex-col gap-4">
          <div className="h-[106px] rounded-rmd border border-line bg-surface" />
          <div className="h-[238px] rounded-rmd border border-line bg-surface" />
          <div className="h-[148px] rounded-rmd border border-line bg-surface" />
        </div>
      )}

      {status === "error" && (
        <div className="rounded-rmd border border-line bg-surface px-5 py-10 text-center">
          <RefreshCw size={22} className="mx-auto text-ink-4" />
          <p className="mt-3 text-body font-semibold text-ink">Couldn&apos;t load analytics</p>
          <p className="mt-1 text-label text-ink-3">Check your connection and try again — your numbers are safe.</p>
          <button
            type="button"
            onClick={() => void load()}
            className="mt-4 inline-flex items-center gap-1.5 rounded-rmd px-4 py-2.5 text-label font-semibold text-accent-ink"
            style={{ background: C.accentCta }}
          >
            <RefreshCw size={15} /> Try again
          </button>
        </div>
      )}

      {data && totals && status !== "error" && (
        <>
          {/* KPI strip (mobile) / grid (desktop) */}
          <div className="grid grid-flow-col auto-cols-[154px] gap-3 overflow-x-auto pb-1 md:grid-flow-row md:auto-cols-auto md:grid-cols-4 md:overflow-visible md:pb-0">
            {kpis.map((kpi) => (
              <div key={kpi.label} className="rounded-rmd border border-line bg-surface p-4">
                <div className="flex items-center justify-between">
                  <span className="text-caption font-medium text-ink-3">{kpi.label}</span>
                  <span className="text-ink-4">{kpi.icon}</span>
                </div>
                <div className="mt-1.5 text-[22px] font-bold leading-none tracking-tight text-ink" style={{ fontVariantNumeric: "tabular-nums" }}>
                  {kpi.value}
                </div>
                <div className="mt-2"><DeltaChip d={kpi.delta} /></div>
                {kpi.hint && <div className="mt-1 text-micro text-ink-4">{kpi.hint}</div>}
              </div>
            ))}
          </div>

          {insights && (
            <>
              <div className="rounded-rmd border border-line bg-surface-2 px-4 py-3.5">
                <div className="flex items-center justify-between">
                  <div>
                    <div className="text-micro font-semibold uppercase tracking-[0.04em] text-ink-4">Last 24 hours</div>
                    <div className="mt-2 flex gap-5">
                      <div><div className="text-[18px] font-bold text-ink" style={{ fontVariantNumeric: "tabular-nums" }}>{fmt(insights.last24h.views)}</div><div className="text-[10.5px] text-ink-4">views</div></div>
                      <div><div className="text-[18px] font-bold text-ink" style={{ fontVariantNumeric: "tabular-nums" }}>{fmt(insights.last24h.engagements)}</div><div className="text-[10.5px] text-ink-4">engagements</div></div>
                      <div><div className="text-[18px] font-bold text-ink" style={{ fontVariantNumeric: "tabular-nums" }}>{fmt(insights.last24h.opens)}</div><div className="text-[10.5px] text-ink-4">opens</div></div>
                      <div><div className="text-[18px] font-bold text-ink" style={{ fontVariantNumeric: "tabular-nums" }}>{fmt(insights.last24h.clicks)}</div><div className="text-[10.5px] text-ink-4">clicks</div></div>
                    </div>
                  </div>
                  <span className="rounded-full border border-line px-2.5 py-1 text-micro font-semibold text-ok">live</span>
                </div>
              </div>

              <Card title="Follower growth" meta={rangeText}>
                <svg viewBox="0 0 340 90" width="100%" style={{ display: "block" }}>
                  <g stroke={C.line} strokeWidth={1}><line x1="0" y1="30" x2="340" y2="30" /><line x1="0" y1="60" x2="340" y2="60" /></g>
                  <polyline
                    points={(() => {
                      const s = insights.dailyFollows;
                      if (s.length < 2) return "";
                      const max = Math.max(1, ...s.map((r) => r.follows));
                      return s.map((r, i) => `${(i / (s.length - 1)) * 340},${86 - (r.follows / max) * 62}`).join(" ");
                    })()}
                    fill="none"
                    stroke={C.accent}
                    strokeWidth={2.2}
                    strokeLinecap="round"
                  />
                </svg>
                <div className="mt-1 flex justify-between text-[10.5px] text-ink-4">
                  <span>{insights.dailyFollows[0]?.day ?? "start"}</span>
                  <span>{insights.dailyFollows[insights.dailyFollows.length - 1]?.day ?? "now"}</span>
                </div>
                <div className="mt-2 text-[12.5px] text-ink-3">
                  +{insights.dailyFollows.reduce((s, r) => s + r.follows, 0)} follows in this period
                </div>
              </Card>

              <Card title="Best time to post" meta="views by hour">
                <div className="flex items-end gap-[3px] h-20">
                  {Array.from({ length: 24 }, (_, h) => {
                    const v = insights.hourlyViews.find((r) => r.hour === h)?.views ?? 0;
                    const max = Math.max(1, ...insights.hourlyViews.map((r) => r.views));
                    const peak = v === max && v > 0;
                    return (
                      <div
                        key={h}
                        className="flex-1 rounded-t-[3px]"
                        style={{ height: `${Math.max(6, Math.round((v / max) * 100))}%`, background: peak ? C.accentCta : C.accent, opacity: v === 0 ? 0.35 : 1 }}
                        title={`${h}:00 — ${v} views`}
                      />
                    );
                  })}
                </div>
                <div className="mt-1 flex justify-between text-[10.5px] text-ink-4"><span>12a</span><span>6a</span><span>12p</span><span>6p</span><span>11p</span></div>
                <div className="mt-2 text-[12.5px] text-ink-3">
                  {(() => {
                    const max = Math.max(0, ...insights.hourlyViews.map((r) => r.views));
                    const peak = insights.hourlyViews.find((r) => r.views === max && max > 0);
                    return peak ? <>Peak {peak.hour}:00–{peak.hour + 1}:00 — post 30 min before.</> : <>Not enough views yet this period.</>;
                  })()}
                </div>
              </Card>
            </>
          )}

          <Card title="Engagements" meta="share of views">
            <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
              {engagement.map((cell) => (
                <div key={cell.label} className="rounded-rmd border border-line bg-surface-2 p-3.5">
                  <div className="text-caption text-ink-3">{cell.label}</div>
                  <div className="mt-1 text-[18px] font-bold text-ink" style={{ fontVariantNumeric: "tabular-nums" }}>{fmt(cell.value)}</div>
                  <div className="text-micro text-ink-4">{cell.rate}% of views</div>
                </div>
              ))}
            </div>
          </Card>

          <Card title={`Daily ${mLabel.toLowerCase()}`} meta={rangeText}>
            <div className="mb-4 overflow-x-auto pb-1">
              <Seg options={CHART_METRICS.map((m) => ({ id: m.key, label: m.label }))} value={metric} onChange={(v) => setMetric(v as ChartMetricKey)} sm />
            </div>
            {noViews && metric === "views" ? (
              <div className="py-8 text-center">
                <p className="text-label font-semibold text-ink">No views in this period</p>
                <p className="mt-1 text-caption text-ink-4">Views appear here as soon as people watch your videos. Share one to get the first bars on this chart.</p>
              </div>
            ) : (
              <>
                <div
                  className="relative flex h-40 items-end gap-[2px]"
                  role="img"
                  aria-label={`${mLabel} over ${data.days} days, peak of ${mFmt(metricPeak)}${peakDay ? ` on ${shortDay(peakDay.day)}` : ""}. Select a bar for its full day breakdown.`}
                >
                  <div className="pointer-events-none absolute inset-0" aria-hidden>
                    <div className="absolute left-0 right-0 top-0 border-t border-line" />
                    <div className="absolute left-0 right-0 top-1/2 border-t border-line" />
                    <div className="absolute bottom-0 left-0 right-0 border-t border-line" />
                  </div>
                  {series.map((d) => {
                    const v = d[metric] ?? 0;
                    const selected = daySel === d.day;
                    return (
                      <button
                        key={d.day}
                        type="button"
                        className={`min-w-0 flex-1 rounded-t-[3px] transition-colors ${
                          selected ? "" : "hover:opacity-80"
                        }`}
                        style={{
                          height: v === 0 || metricPeak === 0 ? 3 : `${Math.max(4, Math.round((v / metricPeak) * 100))}%`,
                          background: selected ? C.accentCta : C.accent,
                          opacity: v === 0 ? 0.35 : 1,
                        }}
                        aria-pressed={selected}
                        aria-label={`${shortDay(d.day)}: ${mFmt(v)}`}
                        onClick={() => setDaySel((p) => (p === d.day ? null : d.day))}
                      />
                    );
                  })}
                </div>
                <div className="mt-2 flex justify-between text-micro text-ink-4">
                  <span>{shortDay(series[0].day)}</span>
                  <span>{shortDay(series[Math.floor((series.length - 1) / 2)].day)}</span>
                  <span>{shortDay(series[series.length - 1].day)}</span>
                </div>
                {selectedRow && (
                  <div className="mt-4 rounded-rmd border border-line bg-surface-2 p-4">
                    <div className="flex items-center justify-between">
                      <span className="text-label font-semibold text-ink">{shortDay(selectedRow.day)}</span>
                      <button type="button" onClick={() => setDaySel(null)} aria-label="Close day detail" className="text-ink-4 hover:text-ink">
                        <X size={14} />
                      </button>
                    </div>
                    <div className="mt-3 grid grid-cols-2 gap-x-4 gap-y-2 sm:grid-cols-3">
                      {CHART_METRICS.map((m) => (
                        <div key={m.key} className="flex items-center justify-between">
                          <span className="text-micro text-ink-4">{m.label}</span>
                          <span className="text-label font-semibold text-ink">
                            {m.key === "watchSec" ? fmtWatch(selectedRow[m.key] ?? 0) : fmt(selectedRow[m.key] ?? 0)}
                          </span>
                        </div>
                      ))}
                    </div>
                  </div>
                )}
                <div className="mt-4 flex flex-wrap gap-x-6 gap-y-2">
                  <span className="text-label text-ink-3">Total <b className="text-ink">{mFmt(metricSum)}</b></span>
                  <span className="text-label text-ink-3">Per day <b className="text-ink">
                    {metric === "watchSec" ? fmtWatch(Math.round(metricSum / data.days)) : fmt(Math.round(metricSum / data.days))}
                  </b></span>
                  <span className="text-label text-ink-3">Best day <b className="text-ink">{mFmt(metricPeak)}{peakDay ? ` · ${shortDay(peakDay.day)}` : ""}</b></span>
                </div>
              </>
            )}
          </Card>

          <div className="grid grid-cols-1 gap-5 lg:grid-cols-2">
            <Card title="From view to click" meta={rangeText}>
              {data.funnel.views === 0 ? (
                <p className="text-caption text-ink-4">The funnel fills in as soon as someone watches one of your videos.</p>
              ) : (
                <div className="flex flex-col gap-4">
                  {funnelSteps.map((s) => {
                    const w = data.funnel.views > 0 ? Math.max(2, Math.round((s.value / data.funnel.views) * 100)) : 0;
                    return (
                      <div key={s.label}>
                        <div className="mb-1.5 flex items-center justify-between text-label">
                          <span className="text-ink-2">{s.label}</span>
                          <span className="font-semibold text-ink" style={{ fontVariantNumeric: "tabular-nums" }}>{fmt(s.value)}</span>
                        </div>
                        <div className="h-2 overflow-hidden rounded-full bg-surface-3">
                          <div className="h-full rounded-full" style={{ width: `${w}%`, background: C.accent }} />
                        </div>
                        <div className="mt-1 text-micro text-ink-4">{s.rate === null ? "baseline" : `${s.rate}% of previous`}</div>
                      </div>
                    );
                  })}
                </div>
              )}
            </Card>

            <Card title="Products" meta={data.products.length > 0 ? `${data.products.length} linked` : undefined}>
              {data.products.length === 0 ? (
                <p className="text-caption text-ink-4">Attach a product to a video to see impressions, product opens, store clicks and coupon copies here.</p>
              ) : (
                <div className="flex flex-col gap-3">
                  {data.products.map((p) => (
                    <div key={p.id} className="rounded-rmd border border-line bg-surface-2 p-3.5">
                      <div className="text-label font-semibold text-ink">{p.title}</div>
                      <div className="mt-1.5 flex flex-wrap gap-x-4 gap-y-1 text-caption text-ink-4">
                        <span>{fmt(p.impressions)} impressions</span>
                        <span>{fmt(p.opens)} opens</span>
                        <span>{fmt(p.storeClicks)} clicks</span>
                        <span>{fmt(p.couponCopies ?? 0)} coupons</span>
                        <span>CTR {p.impressions >= 10 ? `${pctOf(p.storeClicks, p.impressions)}%` : "—"}</span>
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </Card>
          </div>

          <Card title="Where views came from">
            {data.sources.length === 0 ? (
              <p className="text-caption text-ink-4">Traffic sources fill in as your videos get watched from the feed, search and shares.</p>
            ) : (
              <div className="flex flex-col gap-4">
                {data.sources.map((s) => {
                  const pct = totalSourceViews > 0 ? Math.round((s.value / totalSourceViews) * 100) : 0;
                  return (
                    <div key={s.label}>
                      <div className="mb-1.5 flex items-center justify-between text-label">
                        <span className="text-ink-2">{SOURCE_LABELS[s.label] ?? s.label}</span>
                        <span className="text-ink-4">{fmt(s.value)} views · {pct}%</span>
                      </div>
                      <div className="h-2 overflow-hidden rounded-full bg-surface-3">
                        <div className="h-full rounded-full" style={{ width: `${pct}%`, background: C.accent }} />
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
            <div className="mt-5 border-t border-line pt-4 text-label font-semibold text-ink">Shared via</div>
            {data.shareChannels.length === 0 ? (
              <p className="mt-2 text-caption text-ink-4">No shares recorded in this period.</p>
            ) : (
              <div className="mt-3 flex flex-col gap-4">
                {data.shareChannels.map((c) => {
                  const pct = totalChannelShares > 0 ? Math.round((c.value / totalChannelShares) * 100) : 0;
                  return (
                    <div key={c.label}>
                      <div className="mb-1.5 flex items-center justify-between text-label">
                        <span className="text-ink-2">{CHANNEL_LABELS[c.label] ?? c.label}</span>
                        <span className="text-ink-4">{fmt(c.value)} shares · {pct}%</span>
                      </div>
                      <div className="h-2 overflow-hidden rounded-full bg-surface-3">
                        <div className="h-full rounded-full" style={{ width: `${pct}%`, background: C.accent }} />
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </Card>

          <Card title="Top videos" meta={data.completion.current.viewers > 0 ? `${data.completionPct}% reach 90% (${fmt(data.completion.current.viewers)} viewers)` : undefined}>
            <div className="mb-4 overflow-x-auto pb-1">
              <Seg options={TOP_METRICS.map((m) => ({ id: m.key, label: m.label }))} value={topMetric} onChange={(v) => setTopMetric(v as TopMetricKey)} sm />
            </div>
            {topSorted.length === 0 ? (
              <p className="text-caption text-ink-4">Once people start watching, your videos rank here by views, watch time, completion and more.</p>
            ) : (
              <div className="flex flex-col">
                {topSorted.map((v, i) => {
                  const raw = topMetric === "completionPct" ? v.completionPct : v[topMetric] ?? 0;
                  return (
                    <a
                      key={v.videoId}
                      href={`/settings/media/${v.videoId}/analytics`}
                      className="group flex items-center gap-3 border-t border-line py-3 first:border-t-0"
                    >
                      <span className="w-5 text-label font-bold text-ink-4">{i + 1}</span>
                      <span className="min-w-0 flex-1">
                        <span className="block truncate text-label font-semibold text-ink">{v.title || "Untitled video"}</span>
                        <span className="mt-1.5 block h-1.5 overflow-hidden rounded-full bg-surface-3">
                          <span className="block h-full rounded-full" style={{ width: `${topMetricMax > 0 ? Math.max(3, Math.round((raw / topMetricMax) * 100)) : 0}%`, background: C.accent }} />
                        </span>
                      </span>
                      <span className="text-label font-semibold text-ink-2">{topMetricFmt(raw)}</span>
                      <ChevronRight size={16} className="text-ink-4 transition-transform group-hover:translate-x-0.5" />
                    </a>
                  );
                })}
              </div>
            )}
          </Card>

          <Card title="Your audience">
            <div className="flex flex-col gap-4">
              {[
                { label: "New viewers", n: data.viewers.newViewers },
                { label: "Returning viewers", n: data.viewers.returningViewers },
              ].map((row) => {
                const pct = viewerTotal > 0 ? Math.round((row.n / viewerTotal) * 100) : 0;
                return (
                  <div key={row.label}>
                    <div className="mb-1.5 flex items-center justify-between text-label">
                      <span className="text-ink-2">{row.label}</span>
                      <span className="text-ink-4">{fmt(row.n)} · {pct}%</span>
                    </div>
                    <div className="h-2 overflow-hidden rounded-full bg-surface-3">
                      <div className="h-full rounded-full" style={{ width: `${pct}%`, background: C.accent }} />
                    </div>
                  </div>
                );
              })}
            </div>
            <p className="mt-4 border-t border-line pt-3 text-label text-ink-3">
              {data.target.profileToFollowRate}% of profile visitors followed you · {fmt(data.target.profileVisits)} profile visits · {fmt(data.target.follows)} follows
            </p>
          </Card>

          {data.insights.length > 0 && (
            <Card title="Worth knowing">
              <div className="flex flex-col gap-3">
                {data.insights.map((ins) => (
                  <div key={ins.id} className="flex items-start gap-3 rounded-rmd border border-line bg-surface-2 p-4">
                    <span className="mt-0.5 shrink-0" style={{ color: ins.tone === "up" ? C.success : ins.tone === "down" ? C.error : C.ink4 }}>
                      {ins.tone === "up" ? <TrendingUp size={16} /> : ins.tone === "down" ? <TrendingDown size={16} /> : <Minus size={16} />}
                    </span>
                    <span>
                      <span className="block text-label font-semibold text-ink">{ins.title}</span>
                      <span className="mt-0.5 block text-caption leading-relaxed text-ink-3">{ins.body}</span>
                    </span>
                  </div>
                ))}
              </div>
            </Card>
          )}

          <Card title="Account health">
            <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
              <div className="rounded-rmd border border-line bg-surface-2 p-4">
                <div className="text-caption text-ink-4">Plan</div>
                <div className="mt-1 text-label font-semibold text-ink">{subscription.plan} · {subscription.status}</div>
              </div>
              <div className="rounded-rmd border border-line bg-surface-2 p-4">
                <div className="text-caption text-ink-4">Uploads this month</div>
                <div className="mt-1 text-label font-semibold text-ink">{quota.used} of {quota.limit}</div>
              </div>
              <div className="rounded-rmd border border-line bg-surface-2 p-4">
                <div className="text-caption text-ink-4">Remaining</div>
                <div className="mt-1 text-label font-semibold text-ink">{quota.remaining}</div>
              </div>
            </div>
            {quota.remaining === 0 && (
              <p className="mt-3 text-caption text-ink-3">
                You&apos;ve used every upload on your plan this month — the counter resets on your renewal date.
              </p>
            )}
            <div className="mt-4 flex flex-wrap gap-3">
              <a className="inline-flex items-center rounded-rmd px-4 py-2.5 text-label font-semibold text-accent-ink" style={{ background: C.accentCta }} href="/settings/billing">
                Manage plan
              </a>
              <a className="inline-flex items-center rounded-rmd border border-line-strong px-4 py-2.5 text-label font-semibold text-ink-2 hover:text-ink" href="/upload">
                Upload a video
              </a>
            </div>
          </Card>

          <details className="rounded-rmd border border-line bg-surface px-5 py-4">
            <summary className="cursor-pointer text-label font-semibold text-ink-2">Metric definitions</summary>
            <dl className="mt-4 flex flex-col gap-3 text-caption leading-relaxed text-ink-3">
              <div><dt className="font-semibold text-ink-2">View</dt><dd>One per signed-in viewer session per video — a feed slide watched past the visible threshold, or a video page load. Anonymous views count toward totals but not unique viewers.</dd></div>
              <div><dt className="font-semibold text-ink-2">Unique viewers</dt><dd>Distinct signed-in accounts that watched. Anonymous viewers are excluded.</dd></div>
              <div><dt className="font-semibold text-ink-2">Watch time</dt><dd>Summed from 10-second playback heartbeats while a video is actively playing. Heartbeats are credited only for time actually played.</dd></div>
              <div><dt className="font-semibold text-ink-2">Avg watch time</dt><dd>Watch time divided by unique viewers.</dd></div>
              <div><dt className="font-semibold text-ink-2">Completion</dt><dd>Share of viewers who reached 90% of the video within this period.</dd></div>
              <div><dt className="font-semibold text-ink-2">Engagements</dt><dd>Likes + comments + saves + shares.</dd></div>
              <div><dt className="font-semibold text-ink-2">Engagement rate</dt><dd>Engagements divided by views.</dd></div>
              <div><dt className="font-semibold text-ink-2">Product impression</dt><dd>A product card was visible in the dock or rail. Counted since 28 Sep 2026.</dd></div>
              <div><dt className="font-semibold text-ink-2">Product open</dt><dd>A shopper tapped a product card to open its details.</dd></div>
              <div><dt className="font-semibold text-ink-2">Product CTR</dt><dd>Store clicks divided by product impressions. Shown once a product has at least 10 impressions, so tiny samples never produce misleading percentages.</dd></div>
              <div><dt className="font-semibold text-ink-2">Store clicks</dt><dd>Outbound taps that open the store or website — the money-relevant click. The same number appears on every product card.</dd></div>
              <div><dt className="font-semibold text-ink-2">Coupon copies</dt><dd>Shoppers who copied your coupon code, counted wherever the code appears (feed, product sheet, product page).</dd></div>
              <div><dt className="font-semibold text-ink-2">Profile visit</dt><dd>Someone opened your profile page. Your own visits never count.</dd></div>
              <div><dt className="font-semibold text-ink-2">Data range</dt><dd>Analytics begin 28 Sep 2026 — earlier history was not tracked. New metrics (watch time, impressions, profile visits, follows) fill in from that date forward.</dd></div>
            </dl>
          </details>
        </>
      )}
    </div>
  );
}

/**
 * Merged analytics dashboard. The production default (allVideos=false) renders
 * the classic `wk-*` layout byte-identically; the preview flag (allVideos=true)
 * renders the V2 layout with the AllVideos tab section.
 */
export function WorkspaceAnalytics(props: Props & { allVideos?: boolean }) {
  const { allVideos = false, ...rest } = props;
  return allVideos ? <AnalyticsV2View {...rest} /> : <AnalyticsV1View {...rest} />;
}
