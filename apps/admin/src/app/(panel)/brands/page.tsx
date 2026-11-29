"use client";

import { SkeletonRows } from "@/components/admin/Skeleton";
import { useCallback, useEffect, useState } from "react";
import { PageHeader } from "@/components/admin/PageHeader";
import { DataTable, type Column } from "@/components/admin/DataTable";
import { StatusBadge } from "@/components/admin/StatusBadge";
import { Avatar } from "@/lib/ui/Avatar";
import { Button } from "@/lib/ui/Button";
import { reportAdminError } from "@/lib/admin-telemetry";
import { Search, ExternalLink } from "lucide-react";

type BrandRow = {
  id: string;
  name: string;
  handle: string;
  website: string;
  products: number;
  status: string;
  joined: string;
};

export default function BrandsPage() {
  const [rows, setRows] = useState<BrandRow[]>([]);
  const [total, setTotal] = useState(0);
  const [loading, setLoading] = useState(true);
  const [query, setQuery] = useState("");
  const [page, setPage] = useState(1);

  const load = useCallback(async () => {
    setLoading(true);
    try {
      const params = new URLSearchParams();
      if (query.trim()) params.set("q", query.trim());
      params.set("page", String(page));
      params.set("limit", "50");
      const res = await fetch(`/api/brands?${params}`);
      if (res.ok) {
        const data = await res.json();
        setRows(data.brands ?? []);
        setTotal(data.total ?? 0);
      }
    } catch (err) {
      reportAdminError(err, "brands");
    } finally {
      setLoading(false);
    }
  }, [query, page]);

  useEffect(() => {
    const t = setTimeout(load, 250);
    return () => clearTimeout(t);
  }, [load]);

  const [updateBusy, setUpdateBusy] = useState<string | null>(null);
  const [actionError, setActionError] = useState("");

  const update = useCallback(
    async (id: string, status: string) => {
      setUpdateBusy(id);
      setActionError("");
      try {
        const res = await fetch("/api/brands", {
          method: "PATCH",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ id, status }),
        });
        if (!res.ok) {
          const j = await res.json().catch(() => ({}));
          setActionError(j.error ?? "Action failed. Please try again.");
          return;
        }
        await load();
      } catch {
        setActionError("Action failed. Check your connection and try again.");
      } finally {
        setUpdateBusy(null);
      }
    },
    [load]
  );

  const columns: Column<BrandRow>[] = [
    {
      key: "brand",
      header: "Brand",
      width: 200,
      sortValue: (b) => b.name,
      render: (b) => (
        <div className="flex items-center gap-3">
          <Avatar alt={b.name} size={32} />
          <div>
            <p className="font-medium text-ink">{b.name}</p>
            <p className="text-micro text-ink-3">{b.handle}</p>
          </div>
        </div>
      ),
    },
    {
      key: "website",
      header: "Website",
      width: 200,
      sortValue: (b) => b.website,
      render: (b) => (
        <span className="inline-flex items-center gap-1 text-ink-2">
          {b.website}
          <ExternalLink size={12} className="text-ink-3" />
        </span>
      ),
    },
    { key: "products", header: "Products", width: 100, sortValue: (b) => b.products, render: (b) => <span className="font-medium">{b.products.toLocaleString("en-IN")}</span> },
    { key: "status", header: "Status", width: 100, sortValue: (b) => b.status, render: (b) => <StatusBadge status={b.status} /> },
    { key: "joined", header: "Joined", width: 130, render: (b) => <span className="text-ink-3">{b.joined}</span> },
    {
      key: "actions",
      header: "",
      width: 140,
      render: (b) => (
        <Button variant={b.status === "active" ? "ghost" : "secondary"} size="sm" disabled={updateBusy === b.id} onClick={(e) => { e.stopPropagation(); update(b.id, b.status === "active" ? "suspended" : "active"); }}>
          {updateBusy === b.id ? "Working…" : b.status === "active" ? "Suspend" : "Reinstate"}
        </Button>
      ),
    },
  ];

  return (
    <>
      <PageHeader title="Brands" description={`${total} brand accounts`} />
      {actionError && (
        <p role="alert" className="mb-3 rounded-rsm border border-like/20 bg-like/10 px-3 py-2 text-micro text-error">
          {actionError}
        </p>
      )}
      <div className="relative w-full max-w-xs pb-4">
        <Search size={15} className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-ink-3" />
        <input
          type="search"
          value={query}
          onChange={(e) => { setQuery(e.target.value); setPage(1); }}
          placeholder="Search brands"
          className="h-9 w-full rounded-rsm border border-line bg-surface pl-9 pr-3 text-label text-ink placeholder:text-ink-3 focus:border-accent focus:outline-none"
        />
      </div>
      {loading && rows.length === 0 ? (
        <SkeletonRows label="Loading brands…" />
      ) : (
        <>
          <DataTable columns={columns} rows={rows} rowKey={(b) => b.id} virtual />
          <p className="pt-3 text-micro text-ink-3">Showing {rows.length} of {total} brands</p>
          <div className="flex items-center justify-between pt-3">
            <div className="flex items-center gap-2">
              <Button variant="secondary" size="sm" disabled={page <= 1} onClick={() => setPage((p) => Math.max(1, p - 1))}>
                Previous
              </Button>
              <span className="text-micro text-ink-3">Page {page}</span>
              <Button variant="secondary" size="sm" disabled={page * 50 >= total} onClick={() => setPage((p) => p + 1)}>
                Next
              </Button>
            </div>
          </div>
        </>
      )}
    </>
  );
}
