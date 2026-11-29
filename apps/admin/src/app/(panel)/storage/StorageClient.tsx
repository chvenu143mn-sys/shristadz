"use client";
import { SkeletonPanel } from "@/components/admin/Skeleton";
import { useCallback, useEffect, useState } from "react";
import { StatCard } from "@/components/admin/StatCard";
import { Button } from "@/lib/ui/Button";
import { reportAdminError } from "@/lib/admin-telemetry";

export function StorageClient() {
  const [data, setData] = useState<any>(null);
  const [error, setError] = useState("");

  const load = useCallback(() => {
    setError("");
    fetch("/api/storage", { cache: "no-store" })
      .then((r) => (r.ok ? r.json() : null))
      .then((json) => {
        if (json) setData(json);
        else setError("Could not load storage stats.");
      })
      .catch((err) => {
        reportAdminError(err, "storage");
        setError("Could not load storage stats. Check your connection and try again.");
      });
  }, []);

  useEffect(() => {
    const t = setTimeout(load, 250);
    return () => clearTimeout(t);
  }, [load]);

  if (error) {
    return (
      <div className="flex flex-wrap items-center justify-between gap-3 rounded-rmd border border-line bg-surface p-4" role="alert">
        <p className="text-label text-ink">{error}</p>
        <Button variant="secondary" size="sm" onClick={load}>Retry</Button>
      </div>
    );
  }
  if (!data) return <SkeletonPanel label="Loading storage…" compact />;
  const tables = data.tables ?? [];
  const total = tables.reduce((s: number, t: any) => s + (t.bytes ?? 0), 0);
  return (
    <>
      <div className="grid grid-cols-2 gap-3 lg:grid-cols-3">
        <StatCard label="DB size" value={data.dbSize ?? " - "} />
        <StatCard label="Tables" value={String(tables.length)} />
        <StatCard label="Bunny" value={data.bunny?.configured ? "Configured" : "Not configured"} />
      </div>
      <section className="mt-4 rounded-rmd border border-line bg-surface p-5">
        <h2 className="pb-4 text-body font-semibold text-ink">Tables by size</h2>
        {tables.length === 0 ? (
          <p className="text-micro text-ink-3">No tables</p>
        ) : (
          <div className="flex flex-col gap-3">
            {tables.slice(0, 8).map((row: any) => (
              <div key={row.label}>
                <div className="flex justify-between pb-1 text-label">
                  <span className="text-ink">{row.label}</span>
                  <span className="text-ink-2">{(row.bytes / 1024 / 1024).toFixed(2)} MB</span>
                </div>
                <div className="h-1.5 w-full overflow-hidden rounded-full bg-white/8">
                  <div className="h-full rounded-full bg-accent/70" style={{ width: `${Math.min(100, (row.bytes / Math.max(total, 1)) * 100)}%` }} />
                </div>
              </div>
            ))}
          </div>
        )}
      </section>
    </>
  );
}
