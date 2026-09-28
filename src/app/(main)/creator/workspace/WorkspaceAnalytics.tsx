"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import {
  ArrowDownRight,
  ArrowUpRight,
  BarChart3,
  Bookmark,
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
import "./workspace.css";

type DayRow = FullAnalytics["daily"][number];

const EMPTY_DAY: Omit<DayRow, "day"> = {
  views: 0,
  watchSec: 0,
  engagements: 0,
  saves: 0,
  shares: 0,
  productOpens: 0,
  storeClicks: 0,
  couponCopies: 0,
  follows: 0,
  profileVisits: 0,
};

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

const IST_DAY_MS = 24 * 60 * 60 * 1000;
const IST_OFFSET_MS = 5.5 * 60 * 60 * 1000;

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

function istDayKey(ms: number): string {
  return new Date(ms + IST_OFFSET_MS).toISOString().slice(0, 10);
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

function DeltaSpan({ d }: { d: Delta | undefined }) {
  if (!d) return <span className="wk-kpiDelta" />;
  if (d.dir === "new") {
    return (
      <span className="wk-kpiDelta">
        <span className="wk-dNew">New</span>
        <span className="wk-dVs">vs prev</span>
      </span>
    );
  }
  return (
    <span
      className={`wk-kpiDelta ${
        d.dir === "up" ? "wk-kpiDelta--up" : d.dir === "down" ? "wk-kpiDelta--down" : ""
      }`}
    >
      {d.dir === "up" && <ArrowUpRight size={13} strokeWidth={2.4} aria-hidden />}
      {d.dir === "down" && <ArrowDownRight size={13} strokeWidth={2.4} aria-hidden />}
      {d.pct === null ? "—" : `${d.pct > 0 ? "+" : ""}${d.pct}%`}
      <span className="wk-dVs">vs prev</span>
    </span>
  );
}

function InlineEmpty({ title, body }: { title: string; body: string }) {
  return (
    <div className="wk-state wk-stateInline">
      <BarChart3 size={26} className="wk-stateIcon" aria-hidden />
      <p className="wk-stateTitle">{title}</p>
      <p className="wk-stateText">{body}</p>
    </div>
  );
}

type Props = {
  quota: { used: number; limit: number; remaining: number };
  subscription: { plan: string; status: string };
};

export function WorkspaceAnalytics({ quota, subscription }: Props) {
  const [rangeId, setRangeId] = useState<RangeId>("d30");
  const [data, setData] = useState<FullAnalytics | null>(null);
  const [status, setStatus] = useState<"loading" | "ready" | "error">("loading");
  const [metric, setMetric] = useState<ChartMetricKey>("views");
  const [topMetric, setTopMetric] = useState<TopMetricKey>("views");
  const [daySel, setDaySel] = useState<string | null>(null);

  const load = useCallback(async () => {
    setStatus("loading");
    try {
      const res = await fetch(`/api/creator/analytics?range=${rangeId}`, { cache: "no-store" });
      if (!res.ok) throw new Error(`HTTP ${res.status}`);
      const json = (await res.json()) as { analytics: FullAnalytics };
      setData(json.analytics);
      setDaySel(null);
      setStatus("ready");
    } catch {
      setStatus("error");
    }
  }, [rangeId]);

  useEffect(() => {
    load();
  }, [load]);

  // Fill every IST day of the window; anchored at the range END so month
  // ranges (which do not end "today") still line up with their daily rows.
  const series = useMemo<DayRow[]>(() => {
    if (!data) return [];
    const map = new Map(data.daily.map((d) => [d.day, d]));
    const to = Date.parse(data.range.to);
    if (!Number.isFinite(to)) return [];
    const out: DayRow[] = [];
    for (let i = data.days - 1; i >= 0; i--) {
      const key = istDayKey(to - 1 - i * IST_DAY_MS);
      out.push({ ...EMPTY_DAY, day: key, ...(map.get(key) ?? {}) });
    }
    return out;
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
          value: totals.productImpressions >= 10 ? `${totals.productCtr}%` : "—",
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
          <h2 className="wk-title">Analytics</h2>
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
          <p className="wk-stateText">Check your connection and try again — your numbers are safe.</p>
          <button type="button" onClick={load} className="wk-btn">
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
                        <span className="wk-funnelFill" style={{ width: `${w}%` }} />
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
                        {p.impressions >= 10 ? `${pctOf(p.storeClicks, p.impressions)}%` : "—"}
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
                        <div className="wk-srcFill" style={{ width: `${pct}%` }} />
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
                        <div className="wk-srcFill" style={{ width: `${pct}%` }} />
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
                              width: `${
                                topMetricMax > 0 ? Math.max(3, Math.round((raw / topMetricMax) * 100)) : 0
                              }%`,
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
                      <div className="wk-srcFill" style={{ width: `${pct}%` }} />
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
                  You&apos;ve used every upload on your plan this month — the counter resets on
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
              <dd>One per signed-in viewer session per video — a feed slide watched past the visible threshold, or a video page load. Anonymous views count toward totals but not unique viewers.</dd>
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
              <dd>Outbound taps that open the store or website — the money-relevant click. The same number appears on every product card.</dd>
              <dt>Coupon copies</dt>
              <dd>Shoppers who copied your coupon code, counted wherever the code appears (feed, product sheet, product page).</dd>
              <dt>Profile visit</dt>
              <dd>Someone opened your profile page. Your own visits never count.</dd>
              <dt>Data range</dt>
              <dd>Analytics begin 28 Sep 2026 — earlier history was not tracked. New metrics (watch time, impressions, profile visits, follows) fill in from that date forward.</dd>
            </dl>
          </details>
        </>
      )}
    </div>
  );
}
