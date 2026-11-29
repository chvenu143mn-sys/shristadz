"use client";

import { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import { PageHeader } from "@/components/admin/PageHeader";
import { StatCard } from "@/components/admin/StatCard";
import { Button } from "@/lib/ui/Button";
import { StatusBadge } from "@/components/admin/StatusBadge";
import { reportAdminError } from "@/lib/admin-telemetry";

type PrivacyData = {
  deletions: {
    total: number;
    pending: Array<{ id: string; name: string | null; username: string; email: string; purgeAt: string | null; deletedAt: string | null }>;
  };
  consents: {
    total: number;
    recent: Array<{ id: string; userId: string; purpose: string; status: string; grantedAt: string | null; withdrawnAt: string | null; deniedAt: string | null; updatedAt: string }>;
  };
};

export default function PrivacyPage() {
  const [data, setData] = useState<PrivacyData | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");

  const load = useCallback(async () => {
    setLoading(true);
    setError("");
    try {
      const res = await fetch("/api/ops/privacy", { cache: "no-store" });
      if (res.ok) {
        setData(await res.json());
      } else {
        setError("Could not load privacy data.");
      }
    } catch (err) {
      reportAdminError(err, "ops/privacy");
      setError("Could not load privacy data. Check your connection and try again.");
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
      <PageHeader title="Privacy & deletion" description="Deletion requests in grace and recent consent activity">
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
          <div className="grid grid-cols-2 gap-3 lg:grid-cols-3">
            <StatCard label="Pending deletion requests" value={String(data.deletions.total)} />
            <StatCard label="Consent records" value={String(data.consents.total)} />
          </div>

          <section className="mt-4 rounded-rmd border border-line bg-surface p-4">
            <div className="flex items-center justify-between pb-3">
              <h2 className="text-body font-semibold text-ink">Deletion requests (in grace)</h2>
              <Link href="/users" className="rounded-full border border-line bg-surface px-3 py-1.5 text-micro font-medium text-ink-2 hover:text-ink">
                Open Users →
              </Link>
            </div>
            {data.deletions.pending.length === 0 ? (
              <p className="text-micro text-ink-3">No deletion requests pending.</p>
            ) : (
              <ul className="flex flex-col gap-2">
                {data.deletions.pending.map((u) => (
                  <li key={u.id} className="flex flex-wrap items-center gap-3 rounded-rsm border border-line bg-surface-2 p-3">
                    <div className="min-w-0 flex-1">
                      <p className="text-label font-medium text-ink">{u.name ?? u.username}</p>
                      <p className="text-micro text-ink-3">{u.email}</p>
                    </div>
                    <p className="text-micro text-ink-3">
                      {u.purgeAt ? `Grace ends ${new Date(u.purgeAt).toLocaleDateString("en-IN", { day: "numeric", month: "short", year: "numeric" })}` : "Grace end unknown"}
                    </p>
                    <StatusBadge status="pending" />
                  </li>
                ))}
              </ul>
            )}
          </section>

          <section className="mt-4 rounded-rmd border border-line bg-surface p-4">
            <h2 className="pb-3 text-body font-semibold text-ink">Recent consent activity</h2>
            {data.consents.recent.length === 0 ? (
              <p className="text-micro text-ink-3">No consent activity yet.</p>
            ) : (
              <ul className="flex flex-col gap-2">
                {data.consents.recent.map((c) => (
                  <li key={c.id} className="flex flex-wrap items-center gap-3 rounded-rsm border border-line bg-surface-2 p-3">
                    <div className="min-w-0 flex-1">
                      <p className="text-label font-medium text-ink">{c.purpose}</p>
                      <p className="text-micro text-ink-3">{c.userId}</p>
                    </div>
                    <StatusBadge status={c.status === "active" ? "active" : c.status === "withdrawn" ? "resolved" : "pending"} />
                    <p className="text-micro text-ink-3">{new Date(c.updatedAt).toLocaleString("en-IN")}</p>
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
