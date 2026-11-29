"use client";

import { SkeletonCards } from "@/components/admin/Skeleton";
import { useCallback, useEffect, useState } from "react";
import { PageHeader } from "@/components/admin/PageHeader";
import { StatCard } from "@/components/admin/StatCard";
import { StatusBadge } from "@/components/admin/StatusBadge";

type OverviewData = {
  notifications: { total: number; last24h: number };
  queue: { pending: number; processing: number; sent: number; failed: number; dead: number; skipped: number };
  ledger: { byState: Record<string, number>; retryPending: number };
  webSubscriptions: number;
  nativeDevices: { androidActive: number; iosActive: number; total: number };
  provider: {
    fcmConfigured?: boolean;
    fcmEnabled?: boolean;
    webPushConfigured?: boolean;
    [k: string]: unknown;
  };
};

const LEDGER_STATES = ["PENDING", "PROCESSING", "ACCEPTED", "RETRY_PENDING", "FAILED", "SUPPRESSED", "EXPIRED"];

export default function NotificationOverviewPage() {
  const [data, setData] = useState<OverviewData | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(false);

  const load = useCallback(() => {
    fetch("/api/notifications/overview", { cache: "no-store" })
      .then(async (res) => {
        if (!res.ok) throw new Error("overview");
        setData(await res.json());
        setError(false);
      })
      .catch(() => setError(true))
      .finally(() => setLoading(false));
  }, []);

  useEffect(() => {
    load();
    const t = setInterval(load, 30_000);
    return () => clearInterval(t);
  }, [load]);

  const provider = data?.provider ?? {};
  const fcmReady = provider.fcmConfigured === true && provider.fcmEnabled === true;

  return (
    <>
      <PageHeader title="Notification overview" description="Live operational metrics for the unified notification engine" />

      {loading && !data ? (
        <SkeletonCards label="Loading notification overview…" />
      ) : error ? (
        <p className="py-12 text-center text-micro text-error">Couldn&apos;t load overview — refresh</p>
      ) : data ? (
        <>
          <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
            <StatCard label="Notifications (total)" value={String(data.notifications.total)} />
            <StatCard label="Notifications (24h)" value={String(data.notifications.last24h)} />
            <StatCard label="Web subscriptions" value={String(data.webSubscriptions)} />
            <StatCard label="Queue backlog" value={String(data.queue.pending)} />
          </div>

          <div className="mt-4 grid grid-cols-2 gap-3 lg:grid-cols-4">
            <StatCard label="Android active" value={String(data.nativeDevices.androidActive)} />
            <StatCard label="iOS active" value={String(data.nativeDevices.iosActive)} />
            <StatCard label="Total native devices" value={String(data.nativeDevices.total)} />
            <StatCard label="Retry-pending" value={String(data.ledger.retryPending)} />
          </div>

          <section className="mt-4 rounded-rmd border border-line bg-surface p-5">
            <h2 className="pb-3 text-body font-semibold text-ink">Provider health</h2>
            <div className="flex flex-wrap gap-2">
              <StatusBadge status={fcmReady ? "active" : "suspended"} />
              <span className="text-label text-ink-2">
                FCM: {fcmReady ? "configured + enabled" : "not configured / disabled"}
              </span>
              <StatusBadge status={provider.webPushConfigured ? "active" : "suspended"} />
              <span className="text-label text-ink-2">
                Web Push: {provider.webPushConfigured ? "configured" : "unknown"}
              </span>
            </div>
          </section>

          <section className="mt-4 rounded-rmd border border-line bg-surface p-5">
            <h2 className="pb-4 text-body font-semibold text-ink">Per-device delivery ledger (24h)</h2>
            <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-4">
              {LEDGER_STATES.map((s) => (
                <StatCard key={s} label={s.toLowerCase()} value={String(data.ledger.byState[s] ?? 0)} />
              ))}
            </div>
          </section>
        </>
      ) : null}
    </>
  );
}
