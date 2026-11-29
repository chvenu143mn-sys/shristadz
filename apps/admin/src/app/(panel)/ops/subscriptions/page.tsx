"use client";

import { useCallback, useEffect, useState } from "react";
import { PageHeader } from "@/components/admin/PageHeader";
import { StatCard } from "@/components/admin/StatCard";
import { Button } from "@/lib/ui/Button";
import { reportAdminError } from "@/lib/admin-telemetry";

type SubscriptionsData = {
  byPlan: Record<string, { total: number; byStatus: Record<string, number> }>;
  unknownPlans: number;
  upcomingRenewals: Array<{ id: string; email: string; name: string | null; username: string; plan: string; planStatus: string; renewsAt: string }>;
};

export default function SubscriptionsPage() {
  const [data, setData] = useState<SubscriptionsData | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");

  const load = useCallback(async () => {
    setLoading(true);
    setError("");
    try {
      const res = await fetch("/api/ops/subscriptions", { cache: "no-store" });
      if (res.ok) {
        setData(await res.json());
      } else {
        setError("Could not load subscription data.");
      }
    } catch (err) {
      reportAdminError(err, "ops/subscriptions");
      setError("Could not load subscription data. Check your connection and try again.");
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
      <PageHeader title="Subscriptions" description="Read-only plan distribution and upcoming renewals">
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
            {Object.entries(data.byPlan).map(([plan, bucket]) => (
              <StatCard key={plan} label={plan} value={String(bucket.total)} />
            ))}
          </div>

          <section className="mt-4 rounded-rmd border border-line bg-surface p-4">
            <h2 className="pb-3 text-body font-semibold text-ink">Plan × status</h2>
            <div className="overflow-x-auto">
              <table className="w-full text-left text-label">
                <thead>
                  <tr className="text-micro text-ink-3">
                    <th className="py-1.5 pr-3 font-medium">Plan</th>
                    <th className="py-1.5 pr-3 font-medium">Status</th>
                    <th className="py-1.5 pr-3 font-medium">Users</th>
                  </tr>
                </thead>
                <tbody>
                  {Object.entries(data.byPlan).flatMap(([plan, bucket]) => [
                    ...Object.entries(bucket.byStatus).map(([status, count]) => (
                      <tr key={`${plan}:${status}`} className="border-t border-line">
                        <td className="py-2 pr-3 text-ink">{plan}</td>
                        <td className="py-2 pr-3 text-ink-2">{status}</td>
                        <td className="py-2 pr-3 text-ink">{String(count)}</td>
                      </tr>
                    )),
                    ...(Object.keys(bucket.byStatus).length === 0
                      ? [<tr key={`${plan}:empty`} className="border-t border-line"><td className="py-2 pr-3 text-ink">{plan}</td><td className="py-2 pr-3 text-ink-2">—</td><td className="py-2 pr-3 text-ink">0</td></tr>]
                      : []),
                  ])}
                  {data.unknownPlans > 0 && (
                    <tr className="border-t border-line">
                      <td className="py-2 pr-3 text-ink">(unknown)</td>
                      <td className="py-2 pr-3 text-ink-2">—</td>
                      <td className="py-2 pr-3 text-ink">{String(data.unknownPlans)}</td>
                    </tr>
                  )}
                </tbody>
              </table>
            </div>
          </section>

          <section className="mt-4 rounded-rmd border border-line bg-surface p-4">
            <h2 className="pb-3 text-body font-semibold text-ink">Upcoming renewals (next 50)</h2>
            {data.upcomingRenewals.length === 0 ? (
              <p className="text-micro text-ink-3">No upcoming renewals.</p>
            ) : (
              <ul className="flex flex-col gap-2">
                {data.upcomingRenewals.map((u) => (
                  <li key={u.id} className="flex flex-wrap items-center gap-3 rounded-rsm border border-line bg-surface-2 p-3">
                    <div className="min-w-0 flex-1">
                      <p className="text-label font-medium text-ink">{u.name ?? u.username}</p>
                      <p className="text-micro text-ink-3">{u.email}</p>
                    </div>
                    <span className="rounded-full bg-accent-soft px-2.5 py-1 text-micro font-medium text-accent">{u.plan}</span>
                    <span className="text-micro text-ink-3">{u.planStatus}</span>
                    <p className="text-micro text-ink-3">{new Date(u.renewsAt).toLocaleDateString("en-IN", { day: "numeric", month: "short", year: "numeric" })}</p>
                  </li>
                ))}
              </ul>
            )}
          </section>
        </>
      )}
    </>
  );
}
