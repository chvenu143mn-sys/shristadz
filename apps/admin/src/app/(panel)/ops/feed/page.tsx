"use client";

import { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import { PageHeader } from "@/components/admin/PageHeader";
import { StatCard } from "@/components/admin/StatCard";
import { Button } from "@/lib/ui/Button";
import { reportAdminError } from "@/lib/admin-telemetry";

type FeedData = {
  status: { pending: number; published: number; flagged: number; removed: number; deleted: number };
  categories: number;
  recentFlagged: Array<{ id: string; title: string; createdAt: string }>;
};

export default function FeedOpsPage() {
  const [data, setData] = useState<FeedData | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");

  const load = useCallback(async () => {
    setLoading(true);
    setError("");
    try {
      const res = await fetch("/api/ops/feed", { cache: "no-store" });
      if (res.ok) {
        setData(await res.json());
      } else {
        setError("Could not load feed data.");
      }
    } catch (err) {
      reportAdminError(err, "ops/feed");
      setError("Could not load feed data. Check your connection and try again.");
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
      <PageHeader title="Feed Ops" description="Content distribution status (read-only)">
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
            <StatCard label="Published" value={String(data.status.published)} />
            <StatCard label="Pending approval" value={String(data.status.pending)} />
            <StatCard label="Flagged" value={String(data.status.flagged)} />
            <StatCard label="Removed" value={String(data.status.removed)} />
            <StatCard label="Deleted" value={String(data.status.deleted)} />
            <StatCard label="Categories" value={String(data.categories)} />
          </div>

          <section className="mt-4 rounded-rmd border border-line bg-surface p-4">
            <div className="flex items-center justify-between pb-3">
              <h2 className="text-body font-semibold text-ink">Recently flagged</h2>
              <Link href="/moderation" className="rounded-full border border-line bg-surface px-3 py-1.5 text-micro font-medium text-ink-2 hover:text-ink">
                Open Moderation →
              </Link>
            </div>
            {data.recentFlagged.length === 0 ? (
              <p className="text-micro text-ink-3">No flagged videos.</p>
            ) : (
              <ul className="flex flex-col gap-2">
                {data.recentFlagged.map((v) => (
                  <li key={v.id} className="flex flex-wrap items-center gap-3 rounded-rsm border border-line bg-surface-2 p-3">
                    <div className="min-w-0 flex-1">
                      <p className="text-label font-medium text-ink">{v.title}</p>
                      <p className="text-micro text-ink-3">{v.id}</p>
                    </div>
                    <p className="text-micro text-ink-3">{v.createdAt ? new Date(v.createdAt).toLocaleDateString("en-IN") : ""}</p>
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
