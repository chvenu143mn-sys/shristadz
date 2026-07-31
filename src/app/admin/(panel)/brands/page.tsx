"use client";

import { useMemo, useState } from "react";
import { PageHeader } from "@/components/admin/PageHeader";
import { DataTable, type Column } from "@/components/admin/DataTable";
import { StatusBadge } from "@/components/admin/StatusBadge";
import { Avatar } from "@/components/ui/Avatar";
import { Button } from "@/components/ui/Button";
import { brands, type MockBrand } from "@/lib/mock/admin";
import { Search, ExternalLink } from "lucide-react";

export default function BrandsPage() {
  const [query, setQuery] = useState("");

  const rows = useMemo(
    () => brands.filter((b) => b.name.toLowerCase().includes(query.toLowerCase())),
    [query]
  );

  const columns: Column<MockBrand>[] = [
    {
      key: "brand",
      header: "Brand",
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
      render: (b) => (
        <span className="inline-flex items-center gap-1 text-ink-2">
          {b.website}
          <ExternalLink size={12} className="text-ink-3" />
        </span>
      ),
    },
    { key: "products", header: "Products", render: (b) => <span className="font-medium">{b.products?.toLocaleString("en-IN")}</span> },
    { key: "status", header: "Status", render: (b) => <StatusBadge status={b.status} /> },
    { key: "joined", header: "Joined", render: (b) => <span className="text-ink-3">{b.joined}</span> },
    {
      key: "actions",
      header: "",
      render: (b) => (
        <Button variant={b.status === "active" ? "ghost" : "secondary"} size="sm" onClick={(e) => e.stopPropagation()}>
          {b.status === "active" ? "Suspend" : "Reinstate"}
        </Button>
      ),
    },
  ];

  return (
    <>
      <PageHeader title="Brands" description={`${brands.length} brand accounts`} />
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
      <DataTable columns={columns} rows={rows} rowKey={(b) => b.id} />
      <p className="pt-3 text-micro text-ink-3">Showing {rows.length} of {brands.length} brands</p>
    </>
  );
}
