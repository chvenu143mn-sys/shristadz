"use client";

import { SkeletonPanel } from "@/components/admin/Skeleton";
import { useEffect, useState } from "react";
import { PageHeader } from "@/components/admin/PageHeader";
import { StatCard } from "@/components/admin/StatCard";

type Row = {
  productId: string;
  title: string | null;
  impressions: number;
  storeClicks: number;
  couponCopies: number;
  productCtr: number;
};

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
      <PageHeader title="Brand dashboard" description="Per-product impressions, store clicks and coupon copies  -  same numbers as creator analytics." />
      {err && <p className="rounded-rsm border border-danger/30 bg-danger/10 px-3 py-2 text-label text-danger">Failed: {err}</p>}
      {!rows ? (
        <SkeletonPanel label="Loading brand dashboard…" compact />
      ) : rows.length === 0 ? (
        <p className="rounded-rmd border border-line bg-surface p-6 text-center text-caption text-ink-3">No product stats yet  -  once videos get views and shoppers tap Shop, rows appear here.</p>
      ) : (
        <div className="overflow-x-auto rounded-rmd border border-line bg-surface">
          <table className="w-full text-left text-label">
            <thead className="border-b border-line bg-surface-2 text-micro text-ink-3">
              <tr>
                <th className="px-3 py-2 font-medium">Product</th>
                <th className="px-3 py-2 font-medium tabular-nums">Impressions</th>
                <th className="px-3 py-2 font-medium tabular-nums">Store clicks</th>
                <th className="px-3 py-2 font-medium tabular-nums">Coupon copies</th>
                <th className="px-3 py-2 font-medium tabular-nums">Product CTR</th>
              </tr>
            </thead>
            <tbody>
              {rows.map((r) => (
                <tr key={r.productId} className="border-b border-line last:border-0">
                  <td className="px-3 py-2.5">
                    <p className="truncate font-medium text-ink">{r.title ?? r.productId}</p>
                    <p className="truncate text-micro text-ink-3">{r.productId}</p>
                  </td>
                  <td className="px-3 py-2.5 tabular-nums">{r.impressions}</td>
                  <td className="px-3 py-2.5 tabular-nums">{r.storeClicks}</td>
                  <td className="px-3 py-2.5 tabular-nums">{r.couponCopies}</td>
                  <td className="px-3 py-2.5 tabular-nums">{r.impressions >= 10 ? `${r.productCtr}%` : " - "}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
      <div className="mt-3 grid grid-cols-2 gap-3 lg:grid-cols-3">
        <StatCard label="Rows" value={rows ? String(rows.length) : " - "} />
        <StatCard
          label="Top Product CTR"
          value={
            rows && rows.some((r) => r.impressions >= 10)
              ? `${Math.max(...rows.filter((r) => r.impressions >= 10).map((r) => r.productCtr))}%`
              : " - "
          }
        />
        <StatCard label="Source" value="interaction_events" />
      </div>
    </>
  );
}
