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
  storeClicks: number;
  likes: number;
  saves: number;
  shares: number;
  comments: number;
  earningsPaise: number;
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
  }>;
};

const compact = new Intl.NumberFormat("en", { notation: "compact" });

function formatINR(paise: number): string {
  const rupees = paise / 100;
  if (rupees >= 100000) return `₹${(rupees / 100000).toFixed(1)}L`;
  if (rupees >= 1000) return `₹${(rupees / 1000).toFixed(1)}k`;
  return `₹${Math.round(rupees).toLocaleString("en-IN")}`;
}

function pct(n: number, d: number): string {
  if (!d) return "—";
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
          stroke="#FF6A00"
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
            background: accent ? "#FF6A00" : "rgba(255,255,255,.55)",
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
            <img
              src={video.thumbnailUrl}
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
            { label: "Store clicks", value: compact.format(analytics.storeClicks), sub: `${formatINR(analytics.earningsPaise)} earned` },
            { label: "Outbound CTR", value: pct(analytics.storeClicks, analytics.views), sub: "clicks ÷ views" },
            { label: "Hook rate (3s)", value: pct(retention.hookCount, analytics.uniqueViewers || analytics.views), sub: "past 15% mark" },
          ].map((kpi) => (
            <div key={kpi.label} className="st-card">
              <div className="st-card-pad">
                <p style={{ margin: 0, fontSize: 11, fontWeight: 600, letterSpacing: ".04em", textTransform: "uppercase", color: "rgba(255,255,255,.48)" }}>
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
              <strong style={{ color: "#fff" }}>
                {avgSeconds != null ? `${avgSeconds}s (${retention.avgPercent}%)` : `${retention.avgPercent}%`}
              </strong>
              {" · "}
              {compact.format(retention.completedCount)} watched to the end
            </p>
          </div>
        </div>
      </section>

      <section>
        <p className="st-section-head">Commerce funnel</p>
        <div className="st-card">
          <div className="st-card-pad" style={{ display: "flex", flexDirection: "column", gap: 12 }}>
            <FunnelRow label="Video views" value={analytics.views} total={analytics.views} />
            <FunnelRow label="Product dock opens" value={analytics.productOpens} total={analytics.views} />
            <FunnelRow label="Brand store clicks" value={analytics.storeClicks} total={analytics.views} accent />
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
                    <div style={{ height: "100%", width: `${Math.round((p.clicks / topClicks) * 100)}%`, background: "#FF6A00", borderRadius: 999 }} />
                  </div>
                </div>
                <span style={{ fontSize: 13, fontWeight: 700, fontVariantNumeric: "tabular-nums", flex: "none" }}>
                  {compact.format(p.clicks)}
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
            ].map(([label, value]) => (
              <span key={label as string} style={{ color: "rgba(255,255,255,.72)" }}>
                {label}:{" "}
                <strong style={{ color: "#fff", fontVariantNumeric: "tabular-nums" }}>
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
