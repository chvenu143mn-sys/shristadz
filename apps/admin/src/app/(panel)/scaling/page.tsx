"use client";

import { SkeletonCards } from "@/components/admin/Skeleton";
import { useCallback, useEffect, useState } from "react";
import { PageHeader } from "@/components/admin/PageHeader";
import { Button } from "@/lib/ui/Button";

type MetricsSnapshot = {
  captured_at: string;
  writes_per_sec: number | null;
  reads_per_sec: number | null;
  xact_per_sec: number | null;
  cache_hit_ratio: number | null;
  queue_backlog: number | null;
  video_count: number | null;
  user_count: number | null;
  db_active_conns: number | null;
};

type ScalingData = {
  counts: { videoCount: number; userCount: number; interactionCount: number; videoUploadCount: number };
  connections: { active: number; max: number; pct: number };
  slowQueries: Array<{ query: string; mean_ms: number; calls: number }>;
  redis: { status: "ok" | "missing" | "error"; latencyMs: number | null };
  env: { hasPooler: boolean; hasReplica: boolean; hasRedis: boolean };
  queueBacklog?: number;
  metrics?: { latest: MetricsSnapshot | null; history: MetricsSnapshot[] };
  alerts: Array<{ level: "info" | "warn" | "critical"; title: string; detail: string; action?: string }>;
  generatedAt: string;
};

function levelColor(level: string) {
  if (level === "critical") return "border-error/40 bg-error/10 text-error";
  if (level === "warn") return "border-warning/40 bg-warning/10 text-warning";
  return "border-success/30 bg-success/10 text-success";
}

function Sparkline({ values, label }: { values: number[]; label: string }) {
  if (values.length < 2) return <p className="text-micro text-ink-3">Collecting…</p>;
  const min = Math.min(...values);
  const max = Math.max(...values);
  const range = max - min || 1;
  const w = 120;
  const h = 28;
  const pts = values.map((v, i) => `${(i / (values.length - 1)) * w},${h - ((v - min) / range) * h}`).join(" ");
  return (
    <div>
      <svg width={w} height={h} className="text-ink-2">
        <polyline points={pts} fill="none" stroke="currentColor" strokeWidth="1.5" strokeLinejoin="round" strokeLinecap="round" />
      </svg>
      <p className="text-micro text-ink-3">{label}: {min.toFixed(1)}–{max.toFixed(1)}</p>
    </div>
  );
}

const TRIGGERS = [
  { metric: "Writes/sec", threshold: ">100 sustained", action: "Partition interaction_events (GF-22)" },
  { metric: "Reads/sec", threshold: ">500 sustained", action: "Read replica (Supabase)" },
  { metric: "Queue backlog", threshold: ">1000 rows", action: "Notification aggregation (GF-04)" },
  { metric: "DB connections", threshold: ">60% of max", action: "Add pooler (6543)" },
  { metric: "Cache hit ratio", threshold: "<80%", action: "Index review / TTL tuning" },
  { metric: "Videos", threshold: ">50K", action: "pg_trgm search + windowed trending" },
  { metric: "Users", threshold: ">100K", action: "Following precompute + notif decouple" },
];

export default function ScalingPage() {
  const [data, setData] = useState<ScalingData | null>(null);
  const [loading, setLoading] = useState(true);

  const load = useCallback(async () => {
    setLoading(true);
    try {
      const res = await fetch("/api/scaling", { cache: "no-store" });
      if (res.ok) setData(await res.json());
    } catch {
      // Scaling stats poll periodically; a failed poll keeps the last known numbers visible instead of erroring the page.
    }
    setLoading(false);
  }, []);

  useEffect(() => {
    const t = setTimeout(load, 0);
    return () => clearTimeout(t);
  }, [load]);

  return (
    <>
      <PageHeader title="Scaling alerts" description="1M CCU readiness  -  DB, Redis, pooler/replica thresholds">
        <Button variant="secondary" onClick={load} disabled={loading}>
          {loading ? "Refreshing…" : "Refresh"}
        </Button>
      </PageHeader>

      {loading && !data ? (
        <SkeletonCards label="Loading scaling signals…" compact />
      ) : data ? (
        <>
          <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
            <div className="rounded-rmd border border-line bg-surface p-4">
              <p className="text-micro text-ink-3">Connections</p>
              <p className="pt-1 text-title font-bold text-ink">{data.connections.active}/{data.connections.max}</p>
              <p className="text-micro text-ink-3">{data.connections.pct}% used</p>
            </div>
            <div className="rounded-rmd border border-line bg-surface p-4">
              <p className="text-micro text-ink-3">Redis</p>
              <p className="pt-1 text-title font-bold text-ink">{data.redis.status}</p>
              <p className="text-micro text-ink-3">{data.redis.latencyMs ? `${data.redis.latencyMs}ms` : " - "} PING</p>
            </div>
            <div className="rounded-rmd border border-line bg-surface p-4">
              <p className="text-micro text-ink-3">Videos / Users</p>
              <p className="pt-1 text-title font-bold text-ink">{data.counts.videoCount} / {data.counts.userCount}</p>
              <p className="text-micro text-ink-3">{data.counts.interactionCount} events</p>
            </div>
            <div className="rounded-rmd border border-line bg-surface p-4">
              <p className="text-micro text-ink-3">Queue backlog</p>
              <p className="pt-1 text-title font-bold text-ink">{data.queueBacklog ?? 0}</p>
              <p className="text-micro text-ink-3">{(data.queueBacklog ?? 0) > 1000 ? "⚠️ aggregation needed" : "healthy (<1000)"}</p>
            </div>
          </div>

          {data.metrics?.history && data.metrics.history.length > 0 && (
            <section className="mt-4 rounded-rmd border border-line bg-surface p-4">
              <h2 className="pb-3 text-body font-semibold text-ink">Live metrics (5-min snapshots, 7-day window)</h2>
              <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
                <div>
                  <p className="text-micro font-semibold text-ink">Writes/sec</p>
                  <Sparkline values={data.metrics.history.map((m) => m.writes_per_sec ?? 0)} label="w/s" />
                </div>
                <div>
                  <p className="text-micro font-semibold text-ink">Reads/sec</p>
                  <Sparkline values={data.metrics.history.map((m) => m.reads_per_sec ?? 0)} label="r/s" />
                </div>
                <div>
                  <p className="text-micro font-semibold text-ink">DB buffer hit %</p>
                  <Sparkline values={data.metrics.history.map((m) => (m.cache_hit_ratio ?? 0) * 100)} label="%" />
                </div>
                <div>
                  <p className="text-micro font-semibold text-ink">Queue backlog</p>
                  <Sparkline values={data.metrics.history.map((m) => m.queue_backlog ?? 0)} label="rows" />
                </div>
              </div>
              {data.metrics.latest && (
                <p className="pt-3 text-micro text-ink-3">
                  Latest: {data.metrics.latest.writes_per_sec ?? 0} w/s · {data.metrics.latest.reads_per_sec ?? 0} r/s ·{" "}
                  {data.metrics.latest.cache_hit_ratio ? `${Math.round(data.metrics.latest.cache_hit_ratio * 100)}% cache` : " - "} ·{" "}
                  {data.metrics.latest.db_active_conns ?? 0} active conns · captured {new Date(data.metrics.latest.captured_at).toLocaleString("en-IN")}
                </p>
              )}
            </section>
          )}

          <section className="mt-4 rounded-rmd border border-line bg-surface p-4">
            <h2 className="pb-3 text-body font-semibold text-ink">Scaling triggers  -  when to add infrastructure</h2>
            <div className="overflow-x-auto">
              <table className="w-full text-left text-micro">
                <thead>
                  <tr className="border-b border-line text-ink-3">
                    <th className="pb-2 pr-4">Metric</th>
                    <th className="pb-2 pr-4">Current</th>
                    <th className="pb-2 pr-4">Trigger threshold</th>
                    <th className="pb-2">Action when hit</th>
                  </tr>
                </thead>
                <tbody>
                  {TRIGGERS.map((t) => {
                    const m = data.metrics?.latest;
                    const current =
                      t.metric === "Writes/sec" ? `${m?.writes_per_sec ?? 0}/s` :
                      t.metric === "Reads/sec" ? `${m?.reads_per_sec ?? 0}/s` :
                      t.metric === "Queue backlog" ? `${data.queueBacklog ?? 0}` :
                      t.metric === "DB connections" ? `${data.connections.pct}%` :
                      t.metric === "Cache hit ratio" ? m?.cache_hit_ratio ? `${Math.round(m.cache_hit_ratio * 100)}%` : " - " :
                      t.metric === "Videos" ? `${data.counts.videoCount}` :
                      `${data.counts.userCount}`;
                    return (
                      <tr key={t.metric} className="border-b border-line/50">
                        <td className="py-2 pr-4 font-medium text-ink">{t.metric}</td>
                        <td className="py-2 pr-4 text-ink-2">{current}</td>
                        <td className="py-2 pr-4 text-ink-3">{t.threshold}</td>
                        <td className="py-2 text-ink-3">{t.action}</td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
            <p className="pt-3 text-micro text-ink-3">Alerts fire to Discord/Slack automatically via pg_cron + ALERT_WEBHOOK_URL when any threshold is crossed.</p>
          </section>

          <section className="mt-4">
            <h2 className="pb-3 text-body font-semibold text-ink">Alerts</h2>
            <div className="flex flex-col gap-2">
              {data.alerts.map((a, i) => (
                <div key={i} className={`rounded-rmd border p-4 ${levelColor(a.level)}`}>
                  <div className="flex items-start justify-between gap-3">
                    <div>
                      <p className="text-label font-semibold">{a.title}</p>
                      <p className="pt-1 text-micro opacity-80">{a.detail}</p>
                      {a.action && <p className="pt-1 text-micro font-medium">→ {a.action}</p>}
                    </div>
                    <span className="shrink-0 rounded-full border border-current px-2 py-0.5 text-micro font-bold">{a.level}</span>
                  </div>
                </div>
              ))}
            </div>
          </section>

          {data.slowQueries.length > 0 && (
            <section className="mt-4 rounded-rmd border border-line bg-surface p-4">
              <h2 className="pb-3 text-body font-semibold text-ink">Slow queries (pg_stat_statements)</h2>
              <div className="flex flex-col gap-2">
                {data.slowQueries.map((q, i) => (
                  <div key={i} className="rounded-rsm bg-bg p-3">
                    <p className="font-mono text-micro text-ink">{q.query}</p>
                    <p className="pt-1 text-micro text-ink-3">{q.mean_ms}ms mean · {q.calls} calls</p>
                  </div>
                ))}
              </div>
            </section>
          )}

          <p className="pt-4 text-center text-micro text-ink-3">Generated {new Date(data.generatedAt).toLocaleString("en-IN")}</p>
        </>
      ) : (
        <p className="py-10 text-center text-micro text-ink-3">Failed to load</p>
      )}
    </>
  );
}
