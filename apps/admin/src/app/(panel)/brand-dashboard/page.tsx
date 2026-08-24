"use client";

import { useEffect, useState } from "react";
import { PageHeader } from "@/components/admin/PageHeader";
import { StatCard } from "@/components/admin/StatCard";

type Row = { productId: string; title: string | null; views: number; clicks: number; ctr: number };

export default function BrandDashboardPage() {
  const [rows, setRows] = useState<Row[] | null>(null);
  const [err, setErr] = useState<string | null>(null);

  useEffect(() => {
    fetch("/api/brand-dashboard", { cache: "no-store" })
      .then((r) => (r.ok ? r.json() : Promise.reject(new Error(String(r.status)))))
      .then((j) => setRows(j.rows ?? []))
      .catch((e) => setErr(String(e?.message ?? e)));
  }, []);

  return (
    <>
      <PageHeader title="Brand dashboard" description="Per-product views / affiliate clicks / CTR (last 30d). Brands see why Getnayi converts." />
      {err && <p className="rounded-rsm border border-danger/30 bg-danger/10 px-3 py-2 text-label text-danger">Failed: {err}</p>}
      {!rows ? (
        <p className="py-10 text-center text-micro text-ink-3">Loading…</p>
      ) : rows.length === 0 ? (
        <p className="rounded-rmd border border-line bg-surface p-6 text-center text-caption text-ink-3">No product stats yet — once videos get views and shoppers tap Shop, rows appear here.</p>
      ) : (
        <div className="overflow-x-auto rounded-rmd border border-line bg-surface">
          <table className="w-full text-left text-label">
            <thead className="border-b border-line bg-surface-2 text-micro text-ink-3">
              <tr>
                <th className="px-3 py-2 font-medium">Product</th>
                <th className="px-3 py-2 font-medium tabular-nums">Views</th>
                <th className="px-3 py-2 font-medium tabular-nums">Clicks</th>
                <th className="px-3 py-2 font-medium tabular-nums">CTR</th>
              </tr>
            </thead>
            <tbody>
              {rows.map((r) => (
                <tr key={r.productId} className="border-b border-line last:border-0">
                  <td className="px-3 py-2.5">
                    <p className="truncate font-medium text-ink">{r.title ?? r.productId}</p>
                    <p className="truncate text-micro text-ink-3">{r.productId}</p>
                  </td>
                  <td className="px-3 py-2.5 tabular-nums">{r.views}</td>
                  <td className="px-3 py-2.5 tabular-nums">{r.clicks}</td>
                  <td className="px-3 py-2.5 tabular-nums">{r.ctr}%</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
      <div className="mt-3 grid grid-cols-2 gap-3 lg:grid-cols-3">
        <StatCard label="Rows" value={rows ? String(rows.length) : "—"} />
        <StatCard label="Top CTR" value={rows && rows.length ? `${Math.max(...rows.map((r) => r.ctr))}%` : "—"} />
        <StatCard label="Source" value="view + r/affiliate" />
      </div>
    </>
  );
}
