"use client";

import { useCallback, useEffect, useState } from "react";
import { PageHeader } from "@/components/admin/PageHeader";
import { DataTable, type Column } from "@/components/admin/DataTable";
import { StatusBadge } from "@/components/admin/StatusBadge";
import { Avatar } from "@/components/ui/Avatar";
import { Button } from "@/components/ui/Button";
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

  const load = useCallback(async () => {
    setLoading(true);
    try {
      const res = await fetch(`/api/brands${query ? `?q=${encodeURIComponent(query)}` : ""}`);
      if (res.ok) {
        const data = await res.json();
        setRows(data.brands ?? []);
        setTotal(data.total ?? 0);
      }
    } catch (err) {
      console.error(err);
    } finally {
      setLoading(false);
    }
  }, [query]);

  useEffect(() => {
    const t = setTimeout(load, 250);
    return () => clearTimeout(t);
  }, [load]);

  const update = useCallback(
    async (id: string, status: string) => {
      try {
        await fetch("/api/brands", {
          method: "PATCH",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ id, status }),
        });
        load();
      } catch (err) {
        console.error(err);
      }
    },
    [load]
  );

  const columns: Column<BrandRow>[] = [
    {
      key: "brand",
      header: "Brand",
      width: 200,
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
      render: (b) => (
        <span className="inline-flex items-center gap-1 text-ink-2">
          {b.website}
          <ExternalLink size={12} className="text-ink-3" />
        </span>
      ),
    },
    { key: "products", header: "Products", width: 100, render: (b) => <span className="font-medium">{b.products.toLocaleString("en-IN")}</span> },
    { key: "status", header: "Status", width: 100, render: (b) => <StatusBadge status={b.status} /> },
    { key: "joined", header: "Joined", width: 130, render: (b) => <span className="text-ink-3">{b.joined}</span> },
    {
      key: "actions",
      header: "",
      width: 140,
      render: (b) => (
        <Button variant={b.status === "active" ? "ghost" : "secondary"} size="sm" onClick={(e) => { e.stopPropagation(); update(b.id, b.status === "active" ? "suspended" : "active"); }}>
          {b.status === "active" ? "Suspend" : "Reinstate"}
        </Button>
      ),
    },
  ];

  return (
    <>
      <PageHeader title="Brands" description={`${total} brand accounts`} />
      <div className="relative w-full max-w-xs pb-4">
        <Search size={15} className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-ink-3" />
        <input
          type="search"
          value={query}
          onChange={(e) => setQuery(e.target.value)}
          placeholder="Search brands"
          className="h-9 w-full rounded-rsm border border-line bg-surface pl-9 pr-3 text-label text-ink placeholder:text-ink-3 focus:border-accent focus:outline-none"
        />
      </div>
      {loading && rows.length === 0 ? (
        <p className="py-12 text-center text-micro text-ink-3">Loading brands…</p>
      ) : (
        <>
          <DataTable columns={columns} rows={rows} rowKey={(b) => b.id} virtual />
          <p className="pt-3 text-micro text-ink-3">Showing {rows.length} of {total} brands</p>
        </>
      )}
    </>
  );
}
