"use client";

import Link from "next/link";
import { useCallback, useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { PageHeader } from "@/components/admin/PageHeader";
import { DataTable, type Column } from "@/components/admin/DataTable";
import { StatusBadge } from "@/components/admin/StatusBadge";
import { Button } from "@/components/ui/Button";
import { Search } from "lucide-react";
import { cn } from "@/utils/cn";

const filters = ["all", "APPLIED", "APPROVED", "ACTIVE", "COMPLETED", "REJECTED"] as const;

type PilotRow = {
  id: string;
  brandName: string;
  status: string;
  productCount: number;
  createdAt: string;
};

export default function PilotsPage() {
  const router = useRouter();
  const [rows, setRows] = useState<PilotRow[]>([]);
  const [total, setTotal] = useState(0);
  const [loading, setLoading] = useState(true);
  const [query, setQuery] = useState("");
  const [filter, setFilter] = useState<(typeof filters)[number]>("all");

  const load = useCallback(async () => {
    setLoading(true);
    try {
      const params = new URLSearchParams();
      if (filter !== "all") params.set("status", filter);
      if (query) params.set("q", query);
      const res = await fetch(`/api/pilots?${params}`, { cache: "no-store" });
      if (res.ok) {
        const data = await res.json();
        setRows(data.pilots ?? []);
        setTotal(data.total ?? 0);
      }
    } catch (err) {
      console.error(err);
    } finally {
      setLoading(false);
    }
  }, [filter, query]);

  useEffect(() => {
    const t = setTimeout(load, 250);
    return () => clearTimeout(t);
  }, [load]);

  const columns: Column<PilotRow>[] = [
    {
      key: "brand",
      header: "Brand",
      width: 220,
      render: (p) => (
        <div className="min-w-0">
          <p className="truncate font-medium text-ink">{p.brandName}</p>
          <p className="truncate text-micro text-ink-3">{p.id}</p>
        </div>
      ),
    },
    { key: "products", header: "Products", width: 100, render: (p) => <span className="font-medium tabular-nums">{p.productCount}</span> },
    { key: "status", header: "Status", width: 120, render: (p) => <StatusBadge status={p.status.toLowerCase()} /> },
    { key: "created", header: "Created", width: 140, render: (p) => <span className="text-ink-3">{p.createdAt}</span> },
    {
      key: "actions",
      header: "",
      width: 110,
      render: (p) => (
        <Link href={`/pilots/${p.id}`} onClick={(e) => e.stopPropagation()} className="text-label font-medium text-accent hover:underline">
          View
        </Link>
      ),
    },
  ];

  return (
    <>
      <PageHeader title="Brand Pilots" description={`${total} pilots`} />
      <div className="flex flex-wrap items-center gap-3 pb-4">
        <div className="relative w-full max-w-xs">
          <Search size={15} className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-ink-3" />
          <input
            type="search"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Search brand or pilot id"
            className="h-9 w-full rounded-rsm border border-line bg-surface pl-9 pr-3 text-label text-ink placeholder:text-ink-3 focus:border-accent focus:outline-none"
          />
        </div>
        <div className="flex gap-1.5">
          {filters.map((f) => (
            <button
              key={f}
              type="button"
              onClick={() => setFilter(f)}
              className={cn(
                "rounded-full border px-3 py-1.5 text-micro font-medium capitalize transition-colors duration-state ease-calm",
                filter === f ? "border-accent bg-accent-soft text-accent" : "border-line bg-surface text-ink-2 hover:text-ink"
              )}
            >
              {f.toLowerCase()}
            </button>
          ))}
        </div>
      </div>
      {loading && rows.length === 0 ? (
        <p className="py-12 text-center text-micro text-ink-3">Loading pilots…</p>
      ) : (
        <>
          <DataTable columns={columns} rows={rows} rowKey={(p) => p.id} onRowClick={(p) => router.push(`/pilots/${p.id}`)} virtual />
          <p className="pt-3 text-micro text-ink-3">Showing {rows.length} of {total} pilots</p>
        </>
      )}
    </>
  );
}
