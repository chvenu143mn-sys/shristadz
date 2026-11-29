"use client";

import { SkeletonRows } from "@/components/admin/Skeleton";
import { useCallback, useEffect, useState } from "react";
import { PageHeader } from "@/components/admin/PageHeader";
import { DataTable, type Column } from "@/components/admin/DataTable";
import { StatusBadge } from "@/components/admin/StatusBadge";
import { Avatar } from "@/lib/ui/Avatar";
import { VerifiedBadge } from "@/lib/ui/Badge";
import { Button } from "@/lib/ui/Button";
import { reportAdminError } from "@/lib/admin-telemetry";
import { Search } from "lucide-react";

type CreatorRow = {
  id: string;
  name: string;
  handle: string;
  followers: number;
  videos: number;
  status: string;
  verified: boolean;
  converted?: boolean;
  joined: string;
};

export default function CreatorsPage() {
  const [rows, setRows] = useState<CreatorRow[]>([]);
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
      const res = await fetch(`/api/creators?${params}`);
      if (res.ok) {
        const data = await res.json();
        setRows(data.creators ?? []);
        setTotal(data.total ?? 0);
      }
    } catch (err) {
      reportAdminError(err, "creators");
    } finally {
      setLoading(false);
    }
  }, [query, page]);

  useEffect(() => {
    const t = setTimeout(load, 250);
    return () => clearTimeout(t);
  }, [load]);

  const [verifyBusy, setVerifyBusy] = useState<string | null>(null);
  const [actionError, setActionError] = useState("");

  const verify = useCallback(
    async (id: string, isVerified: boolean) => {
      setVerifyBusy(id);
      setActionError("");
      try {
        const res = await fetch("/api/creators", {
          method: "PATCH",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ id, isVerified }),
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
        setVerifyBusy(null);
      }
    },
    [load]
  );

  const columns: Column<CreatorRow>[] = [
    {
      key: "creator",
      header: "Creator",
      width: 220,
      sortValue: (c) => c.name,
      render: (c) => (
        <div className="flex items-center gap-3">
          <Avatar alt={c.name} size={32} />
          <div>
            <p className="flex items-center gap-1 font-medium text-ink">
              {c.name}
              {c.verified && <VerifiedBadge size={13} />}
            </p>
            <p className="flex items-center gap-1 text-micro text-ink-3">
              {c.handle}
              {c.converted && (
                <span className="rounded-full bg-accent-soft px-2 py-0.5 text-[11px] font-semibold text-accent">
                  converted brand
                </span>
              )}
            </p>
          </div>
        </div>
      ),
    },
    { key: "followers", header: "Followers", width: 110, sortValue: (c) => c.followers, render: (c) => <span className="font-medium">{c.followers.toLocaleString()}</span> },
    { key: "videos", header: "Videos", width: 90, sortValue: (c) => c.videos, render: (c) => <span className="text-ink-2">{c.videos}</span> },
    { key: "status", header: "Status", width: 100, sortValue: (c) => c.status, render: (c) => <StatusBadge status={c.status} /> },
    { key: "joined", header: "Joined", width: 130, render: (c) => <span className="text-ink-3">{c.joined}</span> },
    {
      key: "verified",
      header: "Verified",
      width: 120,
      sortValue: (c) => (c.verified ? 1 : 0),
      render: (c) => (
        <Button variant={c.verified ? "ghost" : "secondary"} size="sm" disabled={verifyBusy === c.id} onClick={(e) => { e.stopPropagation(); verify(c.id, !c.verified); }}>
          {verifyBusy === c.id ? "Working…" : c.verified ? "Unverify" : "Verify"}
        </Button>
      ),
    },
  ];

  return (
    <>
      <PageHeader title="Creators" description={`${total} creator accounts`} />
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
          placeholder="Search creators"
          className="h-9 w-full rounded-rsm border border-line bg-surface pl-9 pr-3 text-label text-ink placeholder:text-ink-3 focus:border-accent focus:outline-none"
        />
      </div>
      {loading && rows.length === 0 ? (
        <SkeletonRows label="Loading creators…" />
      ) : (
        <>
          <DataTable columns={columns} rows={rows} rowKey={(c) => c.id} virtual />
          <p className="pt-3 text-micro text-ink-3">Showing {rows.length} of {total} creators</p>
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
