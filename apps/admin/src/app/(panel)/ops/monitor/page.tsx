"use client";

import { useCallback, useEffect, useState } from "react";
import { PageHeader } from "@/components/admin/PageHeader";
import { StatCard } from "@/components/admin/StatCard";
import { Button } from "@/lib/ui/Button";
import { reportAdminError } from "@/lib/admin-telemetry";

type Monitor = {
  webhooks: { total: number; unresolved: number; recent: Array<{ id: string; source: string; errorMessage: string | null; createdAt: string }> };
  uploads: { total: number; failed: number; processing: number; recentFailed: Array<{ guid: string; userId: string; status: string; createdAt: string }> };
  pushQueue: { total: number };
  security: { blocks24h: number };
  redis: { configured: boolean };
};

export default function OpsMonitorPage() {
  const [data, setData] = useState<Monitor | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");

  const load = useCallback(async () => {
    setLoading(true);
    setError("");
    try {
      const res = await fetch("/api/ops/monitor", { cache: "no-store" });
      if (res.ok) {
        setData(await res.json());
      } else {
        setError("Could not load integration status.");
      }
    } catch (err) {
      reportAdminError(err, "ops/monitor");
      setError("Could not load integration status. Check your connection and try again.");
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    const t = setTimeout(() => void load(), 250);
    return () => clearTimeout(t);
  }, [load]);

  return (
    <>
      <PageHeader title="Integration" description="Bunny, webhooks, processing and background delivery health">
        <Button variant="secondary" size="sm" onClick={() => void load()} disabled={loading}>
          {loading ? "Refreshing…" : "Refresh"}
        </Button>
      </PageHeader>

      {error && (
        <div className="mb-4 flex flex-wrap items-center justify-between gap-3 rounded-rmd border border-line bg-surface p-4" role="alert">
          <p className="text-label text-ink">{error}</p>
          <Button variant="secondary" size="sm" onClick={() => void load()}>Retry</Button>
        </div>
      )}

      {data && (
        <>
          <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
            <StatCard label="Unresolved webhooks" value={String(data.webhooks.unresolved)} />
            <StatCard label="Failed uploads" value={String(data.uploads.failed)} />
            <StatCard label="Processing uploads" value={String(data.uploads.processing)} />
            <StatCard label="Delivery queue backlog" value={String(data.pushQueue.total)} />
            <StatCard label="Rate-limit blocks (24h)" value={String(data.security.blocks24h)} />
            <StatCard label="Redis (shared rate-limit store)" value={data.redis.configured ? "Configured" : "In-memory only"} />
          </div>

          <div className="mt-4 grid gap-4 lg:grid-cols-2">
            <section className="rounded-rmd border border-line bg-surface p-4">
              <h2 className="pb-3 text-body font-semibold text-ink">Unresolved webhook events</h2>
              {data.webhooks.recent.length === 0 ? (
                <p className="text-micro text-ink-3">No unresolved events.</p>
              ) : (
                <ul className="flex flex-col gap-2">
                  {data.webhooks.recent.map((e) => (
                    <li key={e.id} className="rounded-rsm border border-line bg-surface-2 p-3">
                      <p className="text-label font-medium text-ink">{e.source}</p>
                      <p className="text-micro text-ink-3">{e.errorMessage ?? "No error message"}</p>
                      <p className="pt-1 text-micro text-ink-3">{e.createdAt ? new Date(e.createdAt).toLocaleString("en-IN") : ""}</p>
                    </li>
                  ))}
                </ul>
              )}
            </section>

            <section className="rounded-rmd border border-line bg-surface p-4">
              <h2 className="pb-3 text-body font-semibold text-ink">Failed video uploads</h2>
              {data.uploads.recentFailed.length === 0 ? (
                <p className="text-micro text-ink-3">No recent failures.</p>
              ) : (
                <ul className="flex flex-col gap-2">
                  {data.uploads.recentFailed.map((u) => (
                    <li key={u.guid} className="rounded-rsm border border-line bg-surface-2 p-3">
                      <p className="font-mono text-micro text-ink">{u.guid}</p>
                      <p className="pt-1 text-micro text-ink-3">
                        {u.createdAt ? new Date(u.createdAt).toLocaleString("en-IN") : ""}
                      </p>
                    </li>
                  ))}
                </ul>
              )}
            </section>
          </div>
        </>
      )}
    </>
  );
}
