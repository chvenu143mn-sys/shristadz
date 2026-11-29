"use client";

import { SkeletonRows } from "@/components/admin/Skeleton";
import { useCallback, useEffect, useState } from "react";
import { PageHeader } from "@/components/admin/PageHeader";
import { DataTable, type Column } from "@/components/admin/DataTable";
import { Badge } from "@/lib/ui/Badge";
import { StatCard } from "@/components/admin/StatCard";
import { reportAdminError } from "@/lib/admin-telemetry";
import { Search, ExternalLink } from "lucide-react";

type CatalogRow = {
  id: string;
  urlHash: string;
  canonicalUrl: string;
  title: string;
  imageUrl: string | null;
  priceMin: number | null;
  priceMax: number | null;
  priceLabel: string;
  storeName: string;
  category: string;
  categoryId: string | null;
  videoCount: number;
  clickCount: number;
  linkCount: number;
  dupeCount: number;
  isDeduped: boolean;
  createdAt: string;
  createdAtLabel: string;
};

export default function CatalogPage() {
  const [rows, setRows] = useState<CatalogRow[]>([]);
  const [total, setTotal] = useState(0);
  const [loading, setLoading] = useState(true);
  const [q, setQ] = useState("");
  const [page, setPage] = useState(1);

  const load = useCallback(async () => {
    setLoading(true);
    try {
      const params = new URLSearchParams();
      if (q.trim()) params.set("q", q.trim());
      params.set("page", String(page));
      params.set("limit", "50");
      const res = await fetch(`/api/catalog?${params}`, { cache: "no-store" });
      if (res.ok) {
        const data = await res.json();
        const list: CatalogRow[] = data.products ?? [];
        setRows(list);
        setTotal(data.total ?? list.length);
      }
    } catch (err) {
      reportAdminError(err, "catalog");
    } finally {
      setLoading(false);
    }
  }, [q, page]);

  useEffect(() => {
    const t = setTimeout(load, 250);
    return () => clearTimeout(t);
  }, [load]);

  const totalVideoCount = rows.reduce((a, r) => a + r.videoCount, 0);
  const dedupedCount = rows.filter((r) => r.isDeduped).length;

  const columns: Column<CatalogRow>[] = [
    {
      key: "title",
      header: "Product",
      width: 300,
      sortValue: (r) => r.title,
      render: (r) => (
        <div className="min-w-0">
          <p className="max-w-[260px] truncate font-medium text-ink" title={r.title}>
            {r.title}
          </p>
          <a
            href={r.canonicalUrl}
            target="_blank"
            rel="noopener noreferrer"
            onClick={(e) => e.stopPropagation()}
            className="inline-flex max-w-[260px] items-center gap-1 truncate text-micro text-ink-3 hover:text-accent"
            title={r.canonicalUrl}
          >
            <span className="truncate">{r.canonicalUrl}</span>
            <ExternalLink size={10} className="shrink-0" />
          </a>
        </div>
      ),
    },
    {
      key: "store",
      header: "Store",
      width: 130,
      sortValue: (r) => r.storeName,
      render: (r) => <Badge variant="muted">{r.storeName}</Badge>,
    },
    {
      key: "category",
      header: "Category",
      width: 130,
      sortValue: (r) => r.category,
      render: (r) => <span className="text-ink-2">{r.category}</span>,
    },
    {
      key: "price",
      header: "Price",
      width: 130,
      sortValue: (r) => r.priceMin ?? null,
      render: (r) => <span className="font-medium text-ink">{r.priceLabel}</span>,
    },
    {
      key: "videoCount",
      header: "Videos",
      width: 90,
      sortValue: (r) => r.videoCount,
      render: (r) => <span className="font-medium text-ink">{r.videoCount}</span>,
    },
    {
      key: "dupes",
      header: "Dupes",
      width: 90,
      sortValue: (r) => r.dupeCount,
      render: (r) =>
        r.dupeCount > 0 ? (
          <span className="rounded-full bg-warning/10 px-2 py-0.5 text-micro font-medium text-warning">{r.dupeCount}</span>
        ) : (
          <span className="text-ink-3"> - </span>
        ),
    },
    {
      key: "clicks",
      header: "Store clicks",
      width: 110,
      sortValue: (r) => r.clickCount,
      render: (r) => <span className="text-ink-2">{r.clickCount}</span>,
    },
    {
      key: "created",
      header: "Created",
      width: 140,
      sortValue: (r) => r.createdAt,
      render: (r) => <span className="text-ink-3">{r.createdAtLabel}</span>,
    },
  ];

  return (
    <>
      <PageHeader title="Catalog (read-only)" description="Normalized product data (urlHash, canonicalUrl), imported offline — a read-only research surface." />

      <div className="grid grid-cols-2 gap-3 pb-6 lg:grid-cols-4">
        <StatCard label="Products" value={loading && rows.length === 0 ? " - " : String(total)} />
        <StatCard label="Videos linked (page)" value={loading && rows.length === 0 ? " - " : String(totalVideoCount)} />
        <StatCard label="Normalized (isDupeOf)" value={loading && rows.length === 0 ? " - " : String(dedupedCount)} />
        <StatCard label="Source" value="Product.urlHash" />
      </div>

      <div className="flex flex-wrap items-center gap-3 pb-4">
        <div className="relative w-full max-w-sm">
          <Search size={15} className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-ink-3" />
          <input
            type="search"
            value={q}
            onChange={(e) => {
              setQ(e.target.value);
              setPage(1);
            }}
            placeholder="Search title, url, store"
            className="h-9 w-full rounded-rsm border border-line bg-surface pl-9 pr-3 text-label text-ink placeholder:text-ink-3 focus:border-accent focus:outline-none"
          />
        </div>
      </div>

      {loading && rows.length === 0 ? (
        <SkeletonRows label="Loading catalog…" />
      ) : (
        <>
          <DataTable columns={columns} rows={rows} rowKey={(r) => r.id} virtual empty="No products in catalog yet" />
          <div className="flex items-center justify-between pt-3">
            <p className="text-micro text-ink-3">Showing {rows.length} of {total} products · videoCount = ProductLink aggregation</p>
            <div className="flex items-center gap-2">
              <button
                type="button"
                disabled={page <= 1}
                onClick={() => setPage((p) => Math.max(1, p - 1))}
                className="rounded-rsm border border-line bg-surface px-3 py-1.5 text-micro font-medium text-ink-2 hover:text-ink disabled:opacity-40"
              >
                Previous
              </button>
              <span className="text-micro text-ink-3">Page {page}</span>
              <button
                type="button"
                disabled={page * 50 >= total}
                onClick={() => setPage((p) => p + 1)}
                className="rounded-rsm border border-line bg-surface px-3 py-1.5 text-micro font-medium text-ink-2 hover:text-ink disabled:opacity-40"
              >
                Next
              </button>
            </div>
          </div>
        </>
      )}
    </>
  );
}
