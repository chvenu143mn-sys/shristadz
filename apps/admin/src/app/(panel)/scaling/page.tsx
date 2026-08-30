"use client";

import { useCallback, useEffect, useState } from "react";
import { PageHeader } from "@/components/admin/PageHeader";
import { Button } from "@/components/ui/Button";

type ScalingData = {
  counts: { videoCount: number; userCount: number; interactionCount: number; videoUploadCount: number };
  connections: { active: number; max: number; pct: number };
  slowQueries: Array<{ query: string; mean_ms: number; calls: number }>;
  redis: { status: "ok" | "missing" | "error"; latencyMs: number | null };
  env: { hasPooler: boolean; hasReplica: boolean; hasRedis: boolean };
  alerts: Array<{ level: "info" | "warn" | "critical"; title: string; detail: string; action?: string }>;
  generatedAt: string;
};

function levelColor(level: string) {
  if (level === "critical") return "border-red-500/40 bg-red-500/10 text-red-300";
  if (level === "warn") return "border-amber-500/40 bg-amber-500/10 text-amber-300";
  return "border-emerald-500/30 bg-emerald-500/10 text-emerald-300";
}

export default function ScalingPage() {
  const [data, setData] = useState<ScalingData | null>(null);
  const [loading, setLoading] = useState(true);

  const load = useCallback(async () => {
    setLoading(true);
    try {
      const res = await fetch("/api/scaling", { cache: "no-store" });
      if (res.ok) setData(await res.json());
    } catch {}
    setLoading(false);
  }, []);

  useEffect(() => {
    const t = setTimeout(load, 0);
    return () => clearTimeout(t);
  }, [load]);

  return (
    <>
      <PageHeader title="Scaling alerts" description="1M CCU readiness — DB, Redis, pooler/replica thresholds">
        <Button variant="secondary" onClick={load} disabled={loading}>
          {loading ? "Refreshing…" : "Refresh"}
        </Button>
      </PageHeader>

      {loading && !data ? (
        <p className="py-10 text-center text-micro text-ink-3">Loading scaling signals…</p>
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
              <p className="text-micro text-ink-3">{data.redis.latencyMs ? `${data.redis.latencyMs}ms` : "—"} PING</p>
            </div>
            <div className="rounded-rmd border border-line bg-surface p-4">
              <p className="text-micro text-ink-3">Videos / Users</p>
              <p className="pt-1 text-title font-bold text-ink">{data.counts.videoCount} / {data.counts.userCount}</p>
              <p className="text-micro text-ink-3">{data.counts.interactionCount} events</p>
            </div>
            <div className="rounded-rmd border border-line bg-surface p-4">
              <p className="text-micro text-ink-3">Pooler / Replica</p>
              <p className="pt-1 text-title font-bold text-ink">{data.env.hasPooler ? "Pooler OK" : "No pooler"} / {data.env.hasReplica ? "Replica OK" : "No replica"}</p>
              <p className="text-micro text-ink-3">Env configured</p>
            </div>
          </div>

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
                    <span className="shrink-0 rounded-full border border-current px-2 py-0.5 text-micro font-bold uppercase">{a.level}</span>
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
