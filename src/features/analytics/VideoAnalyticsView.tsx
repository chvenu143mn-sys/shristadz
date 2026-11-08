import { colors } from "@/design-system";

export type VideoAnalytics = {
  video: {
    id: string;
    title: string | null;
    description: string | null;
    thumbnailUrl: string | null;
    duration: number;
    status: string;
    contentType: string | null;
    categoryId: string | null;
    createdAt: string;
  };
  views: number;
  uniqueViewers: number;
  productOpens: number;
  impressions: number;
  storeClicks: number;
  couponCopies: number;
  likes: number;
  saves: number;
  shares: number;
  comments: number;
  watchSec: number;
  followsGained: number;
  sources: Array<{ source: string; views: number }>;
  shareChannels: Array<{ channel: string; shares: number }>;
  funnel: {
    views: number;
    engagements: number;
    productOpens: number;
    storeClicks: number;
  };
  vsAverage?: {
    avgViews?: number;
    avgSaveRate?: number;
    avgStoreCtr?: number;
  };
  retention: {
    avgPercent: number;
    completedCount: number;
    hookCount: number;
    curve: number[];
  };
  products: Array<{
    id: string;
    title: string | null;
    price: string | number | null;
    storeName: string | null;
    imageUrl: string | null;
    clicks: number;
    impressions: number;
    couponCopies: number;
  }>;
};

const compact = new Intl.NumberFormat("en", { notation: "compact" });

function fmtSec(sec: number): string {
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

const SRC_LABELS: Record<string, string> = {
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

const CH_LABELS: Record<string, string> = {
  device: "Device share sheet",
  copy: "Copy link",
  other: "Other",
  unknown: "Unclassified",
};

function pct(n: number, d: number): string {
  if (!d) return " - ";
  return `${((n / d) * 100).toFixed(1)}%`;
}

function RetentionCurve({ curve, duration }: { curve: number[]; duration: number }) {
  const W = 300;
  const H = 96;
  const max = Math.max(1, ...curve);
  const pts = curve.map((c, i) => {
    const x = (i / Math.max(curve.length - 1, 1)) * W;
    const y = H - 6 - (c / max) * (H - 16);
    return `${x.toFixed(1)},${y.toFixed(1)}`;
  });
  return (
    <div>
      <svg
        viewBox={`0 0 ${W} ${H}`}
        role="img"
        aria-label="Audience retention curve"
        style={{ width: "100%", height: "auto", display: "block" }}
      >
        {[0.25, 0.5, 0.75].map((f) => (
          <line
            key={f}
            x1={0}
            x2={W}
            y1={H * f}
            y2={H * f}
            stroke="rgba(255,255,255,.08)"
            strokeWidth={1}
          />
        ))}
        <polyline
          points={pts.join(" ")}
          fill="none"
          stroke={colors.accent}
          strokeWidth={2.5}
          strokeLinecap="round"
          strokeLinejoin="round"
        />
      </svg>
      <div
        style={{
          display: "flex",
          justifyContent: "space-between",
          fontSize: 11,
          color: "rgba(255,255,255,.48)",
          fontVariantNumeric: "tabular-nums",
        }}
      >
        <span>0s</span>
        <span>{duration > 0 ? `${duration}s` : "end"}</span>
      </div>
    </div>
  );
}

function FunnelRow({ label, value, total, accent }: { label: string; value: number; total: number; accent?: boolean }) {
  const width = total > 0 ? Math.max(2, Math.round((value / total) * 100)) : 0;
  return (
    <div style={{ display: "flex", flexDirection: "column", gap: 4 }}>
      <div style={{ display: "flex", justifyContent: "space-between", fontSize: 13 }}>
        <span style={{ color: "rgba(255,255,255,.72)" }}>{label}</span>
        <span style={{ fontWeight: 700, fontVariantNumeric: "tabular-nums" }}>
          {compact.format(value)}
          <span style={{ fontWeight: 500, color: "rgba(255,255,255,.48)" }}> · {pct(value, total)}</span>
        </span>
      </div>
      <div style={{ height: 8, borderRadius: 999, background: "rgba(255,255,255,.08)", overflow: "hidden" }}>
        <div
          style={{
            height: "100%",
            width: `${width}%`,
            borderRadius: 999,
            background: accent ? colors.accent : "rgba(255,255,255,.55)",
          }}
        />
      </div>
    </div>
  );
}

export function VideoAnalyticsView({ analytics }: { analytics: VideoAnalytics }) {
  const { video, retention } = analytics;
  const avgSeconds =
    video.duration > 0 ? Math.round((retention.avgPercent / 100) * video.duration) : null;
  const topClicks = Math.max(1, ...analytics.products.map((p) => p.clicks));

  return (
    <div style={{ display: "flex", flexDirection: "column", gap: 16 }}>
      <section className="st-card">
        <div className="st-card-pad" style={{ display: "flex", gap: 12, alignItems: "center" }}>
          {video.thumbnailUrl ? (
            // eslint-disable-next-line @next/next/no-img-element
            <img loading="lazy" decoding="async" src={video.thumbnailUrl}
              alt=""
              style={{ width: 56, height: 72, borderRadius: 8, objectFit: "cover", flex: "none" }}
            />
          ) : null}
          <div style={{ minWidth: 0 }}>
            <p style={{ margin: 0, fontSize: 15, fontWeight: 700, overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }}>
              {video.title || "Untitled video"}
            </p>
            <p style={{ margin: "4px 0 0", fontSize: 12, color: "rgba(255,255,255,.48)" }}>
              {video.status}
              {video.duration > 0 ? ` · ${video.duration}s` : ""}
              {` · ${analytics.products.length} product${analytics.products.length === 1 ? "" : "s"}`}
            </p>
          </div>
        </div>
      </section>

      <section>
        <p className="st-section-head">Performance</p>
        <div
          style={{
            display: "grid",
            gridTemplateColumns: "repeat(2, 1fr)",
            gap: 8,
          }}
        >
          {[
            { label: "Views", value: compact.format(analytics.views), sub: `${compact.format(analytics.uniqueViewers)} unique` },
            { label: "Watch time", value: fmtSec(analytics.watchSec ?? 0), sub: "from play heartbeats" },
            {
              label: "Avg watch time",
              value: analytics.uniqueViewers > 0 ? fmtSec(Math.round((analytics.watchSec ?? 0) / analytics.uniqueViewers)) : " - ",
              sub: "per viewer",
            },
            { label: "Store clicks", value: compact.format(analytics.storeClicks), sub: "outbound to store" },
            { label: "Coupon copies", value: compact.format(analytics.couponCopies ?? 0), sub: "codes copied" },
            {
              label: "Product CTR",
              value: (analytics.impressions ?? 0) >= 10 ? pct(analytics.storeClicks, analytics.impressions) : " - ",
              sub: "store clicks ÷ impressions",
            },
            { label: "Hook rate (3s)", value: pct(retention.hookCount, analytics.uniqueViewers || analytics.views), sub: "past 15% mark" },
          ].map((kpi) => (
            <div key={kpi.label} className="st-card">
              <div className="st-card-pad">
                <p style={{ margin: 0, fontSize: 12, fontWeight: 600, color: "rgba(255,255,255,.48)" }}>
                  {kpi.label}
                </p>
                <p style={{ margin: "6px 0 0", fontSize: 22, fontWeight: 700, fontVariantNumeric: "tabular-nums" }}>
                  {kpi.value}
                </p>
                <p style={{ margin: "2px 0 0", fontSize: 12, color: "rgba(255,255,255,.48)" }}>{kpi.sub}</p>
              </div>
            </div>
          ))}
        </div>
      </section>

      <section>
        <p className="st-section-head">Audience retention</p>
        <div className="st-card">
          <div className="st-card-pad" style={{ display: "flex", flexDirection: "column", gap: 10 }}>
            <RetentionCurve curve={retention.curve} duration={video.duration} />
            <p style={{ margin: 0, fontSize: 13, color: "rgba(255,255,255,.72)" }}>
              Avg watch{" "}
              <strong style={{ color: colors.ink }}>
                {avgSeconds != null ? `${avgSeconds}s (${retention.avgPercent}%)` : `${retention.avgPercent}%`}
              </strong>
              {" · "}
              {compact.format(retention.completedCount)} watched to the end
            </p>
          </div>
        </div>
      </section>

      <section>
        <p className="st-section-head">Conversion funnel</p>
        <div className="st-card">
          <div className="st-card-pad" style={{ display: "flex", flexDirection: "column", gap: 12 }}>
            <FunnelRow label="Video views" value={analytics.funnel.views} total={analytics.views} />
            <FunnelRow label="Engagements" value={analytics.funnel.engagements} total={analytics.views} />
            <FunnelRow label="Product opens" value={analytics.funnel.productOpens} total={analytics.views} />
            <FunnelRow label="Store clicks" value={analytics.funnel.storeClicks} total={analytics.views} accent />
          </div>
        </div>
      </section>

      <section>
        <p className="st-section-head">Traffic sources</p>
        <div className="st-card">
          {analytics.sources.length === 0 ? (
            <div className="st-card-pad" style={{ fontSize: 13, color: "rgba(255,255,255,.48)" }}>
              No views recorded for this video yet.
            </div>
          ) : (
            analytics.sources.map((s, i) => (
              <div
                key={s.source}
                style={{
                  display: "flex",
                  alignItems: "center",
                  gap: 10,
                  padding: "10px 14px",
                  borderBottom: i === analytics.sources.length - 1 ? 0 : "1px solid rgba(255,255,255,.08)",
                }}
              >
                <span style={{ flex: 1, fontSize: 13 }}>{SRC_LABELS[s.source] ?? s.source}</span>
                <span style={{ fontSize: 13, fontWeight: 700, fontVariantNumeric: "tabular-nums" }}>
                  {compact.format(s.views)}
                  <span style={{ fontWeight: 500, color: "rgba(255,255,255,.48)" }}>
                    {" "}
                    · {pct(s.views, analytics.views)}
                  </span>
                </span>
              </div>
            ))
          )}
        </div>
        <div className="st-card" style={{ marginTop: 8 }}>
          <div className="st-card-pad" style={{ display: "flex", flexWrap: "wrap", gap: "8px 20px", fontSize: 13 }}>
            <span style={{ color: "rgba(255,255,255,.48)", width: "100%" }}>Shared via</span>
            {analytics.shareChannels.length === 0 ? (
              <span style={{ color: "rgba(255,255,255,.48)" }}>No shares recorded yet.</span>
            ) : (
              analytics.shareChannels.map((c) => (
                <span key={c.channel} style={{ color: "rgba(255,255,255,.72)" }}>
                  {CH_LABELS[c.channel] ?? c.channel}:{" "}
                  <strong style={{ color: colors.ink, fontVariantNumeric: "tabular-nums" }}>
                    {compact.format(c.shares)}
                  </strong>
                </span>
              ))
            )}
          </div>
        </div>
      </section>

      <section>
        <p className="st-section-head">Compared to your average</p>
        <div className="st-card">
          <div className="st-card-pad" style={{ display: "flex", flexDirection: "column", gap: 12 }}>
            {[
              {
                label: "Views",
                mine: analytics.views,
                avg: analytics.vsAverage?.avgViews ?? 0,
                fmt: (n: number) => compact.format(n),
              },
              {
                label: "Save rate",
                mine: analytics.views > 0 ? Math.round((analytics.saves / analytics.views) * 1000) / 10 : 0,
                avg: analytics.vsAverage?.avgSaveRate ?? 0,
                fmt: (n: number) => `${n}%`,
              },
              {
                label: "Product CTR",
                mine:
                  (analytics.impressions ?? 0) >= 10
                    ? Math.round((analytics.storeClicks / analytics.impressions) * 1000) / 10
                    : 0,
                avg: analytics.vsAverage?.avgStoreCtr ?? 0,
                fmt: (n: number) => `${n}%`,
              },
            ].map((row) => {
              const max = Math.max(row.mine, row.avg, 1);
              return (
                <div key={row.label} style={{ display: "flex", flexDirection: "column", gap: 5 }}>
                  <div style={{ display: "flex", justifyContent: "space-between", fontSize: 13 }}>
                    <span style={{ color: "rgba(255,255,255,.72)" }}>{row.label}</span>
                    <span style={{ fontVariantNumeric: "tabular-nums" }}>
                      <strong>This video {row.fmt(row.mine)}</strong>
                      <span style={{ color: "rgba(255,255,255,.48)" }}>
                        {" "}
                        · your average {row.fmt(row.avg)}
                      </span>
                    </span>
                  </div>
                  <div style={{ height: 6, borderRadius: 999, background: "rgba(255,255,255,.08)", overflow: "hidden" }}>
                    <div
                      style={{
                        height: "100%",
                        width: `${Math.max(2, Math.round((row.mine / max) * 100))}%`,
                        borderRadius: 999,
                        background: colors.accent,
                      }}
                    />
                  </div>
                  <div style={{ height: 6, borderRadius: 999, background: "rgba(255,255,255,.08)", overflow: "hidden" }}>
                    <div
                      style={{
                        height: "100%",
                        width: `${Math.max(2, Math.round((row.avg / max) * 100))}%`,
                        borderRadius: 999,
                        background: "rgba(255,255,255,.38)",
                      }}
                    />
                  </div>
                </div>
              );
            })}
            <p style={{ margin: 0, fontSize: 12, color: "rgba(255,255,255,.48)" }}>
              Orange = this video · grey = your average across videos with at least one view.
            </p>
          </div>
        </div>
      </section>

      {analytics.products.length > 0 && (
        <section>
          <p className="st-section-head">Products in this video</p>
          <div className="st-card">
            {analytics.products.map((p, i) => (
              <div
                key={p.id}
                style={{
                  display: "flex",
                  alignItems: "center",
                  gap: 10,
                  padding: "10px 14px",
                  borderBottom: i === analytics.products.length - 1 ? 0 : "1px solid rgba(255,255,255,.08)",
                }}
              >
                <div style={{ flex: 1, minWidth: 0 }}>
                  <p style={{ margin: 0, fontSize: 13, fontWeight: 600, overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }}>
                    {p.title || "Untitled product"}
                  </p>
                  <div
                    style={{
                      height: 5,
                      borderRadius: 999,
                      background: "rgba(255,255,255,.08)",
                      marginTop: 6,
                      overflow: "hidden",
                    }}
                  >
                    <div style={{ height: "100%", width: `${Math.round((p.clicks / topClicks) * 100)}%`, background: colors.accent, borderRadius: 999 }} />
                  </div>
                </div>
                <span
                  style={{
                    fontSize: 13,
                    fontWeight: 700,
                    fontVariantNumeric: "tabular-nums",
                    flex: "none",
                    textAlign: "right",
                  }}
                >
                  {compact.format(p.clicks)} store {p.clicks === 1 ? "click" : "clicks"}
                  {(p.couponCopies ?? 0) > 0 && (
                    <span
                      style={{
                        display: "block",
                        fontSize: 11.5,
                        fontWeight: 500,
                        color: "rgba(255,255,255,.48)",
                      }}
                    >
                      {p.couponCopies} coupon {p.couponCopies === 1 ? "copy" : "copies"}
                    </span>
                  )}
                </span>
              </div>
            ))}
          </div>
        </section>
      )}

      <section>
        <p className="st-section-head">Engagement</p>
        <div className="st-card">
          <div className="st-card-pad" style={{ display: "flex", flexWrap: "wrap", gap: "8px 20px", fontSize: 13 }}>
            {[
              ["Likes", analytics.likes],
              ["Comments", analytics.comments],
              ["Saves", analytics.saves],
              ["Shares", analytics.shares],
              ["Follows gained", analytics.followsGained ?? 0],
            ].map(([label, value]) => (
              <span key={label as string} style={{ color: "rgba(255,255,255,.72)" }}>
                {label}:{" "}
                <strong style={{ color: colors.ink, fontVariantNumeric: "tabular-nums" }}>
                  {compact.format(value as number)}
                </strong>{" "}
                <span style={{ color: "rgba(255,255,255,.48)" }}>({pct(value as number, analytics.views)})</span>
              </span>
            ))}
          </div>
        </div>
      </section>
    </div>
  );
}
