"use client";

import { useMemo, useState } from "react";
import { PageHeader } from "@/components/admin/PageHeader";
import { DataTable, type Column } from "@/components/admin/DataTable";
import { StatusBadge } from "@/components/admin/StatusBadge";
import { Avatar } from "@/components/ui/Avatar";
import { VerifiedBadge } from "@/components/ui/Badge";
import { Button } from "@/components/ui/Button";
import { creators, type MockCreator } from "@/lib/mock/admin";
import { Search } from "lucide-react";

export default function CreatorsPage() {
  const [query, setQuery] = useState("");

  const rows = useMemo(
    () =>
      creators.filter(
        (c) =>
          c.name.toLowerCase().includes(query.toLowerCase()) ||
          c.handle.toLowerCase().includes(query.toLowerCase())
      ),
    [query]
  );

  const columns: Column<MockCreator>[] = [
    {
      key: "creator",
      header: "Creator",
      render: (c) => (
        <div className="flex items-center gap-3">
          <Avatar alt={c.name} size={32} />
          <div>
            <p className="flex items-center gap-1 font-medium text-ink">
              {c.name}
              {c.verified && <VerifiedBadge size={13} />}
            </p>
            <p className="text-micro text-ink-3">{c.handle}</p>
          </div>
        </div>
      ),
    },
    { key: "followers", header: "Followers", render: (c) => <span className="font-medium">{c.followers}</span> },
    { key: "videos", header: "Videos", render: (c) => <span className="text-ink-2">{c.videos}</span> },
    { key: "status", header: "Status", render: (c) => <StatusBadge status={c.status} /> },
    { key: "joined", header: "Joined", render: (c) => <span className="text-ink-3">{c.joined}</span> },
    {
      key: "verified",
      header: "Verified",
      render: (c) => (
        <Button variant={c.verified ? "ghost" : "secondary"} size="sm" onClick={(e) => e.stopPropagation()}>
          {c.verified ? "Unverify" : "Verify"}
        </Button>
      ),
    },
  ];

  return (
    <>
      <PageHeader title="Creators" description={`${creators.length} creator accounts`} />
      <div className="relative w-full max-w-xs pb-4">
        <Search size={15} className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-ink-3" />
        <input
          type="search"
          value={query}
          onChange={(e) => setQuery(e.target.value)}
          placeholder="Search creators"
          className="h-9 w-full rounded-rsm border border-line bg-surface pl-9 pr-3 text-label text-ink placeholder:text-ink-3 focus:border-accent focus:outline-none"
        />
      </div>
      <DataTable columns={columns} rows={rows} rowKey={(c) => c.id} />
      <p className="pt-3 text-micro text-ink-3">Showing {rows.length} of {creators.length} creators</p>
    </>
  );
}
