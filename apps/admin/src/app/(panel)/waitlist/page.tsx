"use client";

import { SkeletonRows } from "@/components/admin/Skeleton";
import { useCallback, useEffect, useState } from "react";
import { PageHeader } from "@/components/admin/PageHeader";
import { DataTable, type Column } from "@/components/admin/DataTable";
import { Badge } from "@/lib/ui/Badge";
import { Button } from "@/lib/ui/Button";
import { reportAdminError } from "@/lib/admin-telemetry";
import { Search, Download } from "lucide-react";

type WaitlistRow = {
  id: string;
  email: string;
  source: string | null;
  variant: string | null;
  follow_up_answer: boolean | null;
  followUpAnswer: boolean | null;
  created_at: string;
  createdAt: string;
  createdAtLabel: string;
};

export default function WaitlistPage() {
  const [rows, setRows] = useState<WaitlistRow[]>([]);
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
      const res = await fetch(`/api/waitlist?${params}`, { cache: "no-store" });
      if (res.ok) {
        const data = await res.json();
        const list: WaitlistRow[] = data.waitlist ?? [];
        setRows(list);
        setTotal(data.total ?? list.length);
      }
    } catch (err) {
      reportAdminError(err, "waitlist");
    } finally {
      setLoading(false);
    }
  }, [query, page]);

  useEffect(() => {
    const t = setTimeout(load, 250);
    return () => clearTimeout(t);
  }, [load]);

  const exportCsv = useCallback(async () => {
    const params = new URLSearchParams();
    params.set("format", "csv");
    if (query.trim()) params.set("q", query.trim());
    try {
      const res = await fetch(`/api/waitlist?${params}`, { cache: "no-store" });
      if (!res.ok) return;
      const blob = await res.blob();
      const url = URL.createObjectURL(blob);
      const a = document.createElement("a");
      a.href = url;
      a.download = `waitlist-${new Date().toISOString().slice(0, 10)}.csv`;
      document.body.appendChild(a);
      a.click();
      a.remove();
      URL.revokeObjectURL(url);
    } catch (err) {
      reportAdminError(err, "waitlist");
    }
  }, [query]);

  const columns: Column<WaitlistRow>[] = [
    {
      key: "email",
      header: "Email",
      width: 260,
      sortValue: (r) => r.email,
      render: (r) => <span className="font-medium text-ink">{r.email}</span>,
    },
    {
      key: "source",
      header: "Source",
      width: 140,
      sortValue: (r) => r.source,
      render: (r) => (r.source ? <Badge variant="muted">{r.source}</Badge> : <span className="text-ink-3"> - </span>),
    },
    {
      key: "variant",
      header: "Variant",
      width: 110,
      sortValue: (r) => r.variant,
      render: (r) => (r.variant ? <Badge variant="muted">{r.variant}</Badge> : <span className="text-ink-3"> - </span>),
    },
    {
      key: "follow_up",
      header: "Follow-up",
      width: 120,
      sortValue: (r) => (r.follow_up_answer == null ? null : r.follow_up_answer ? 1 : 0),
      render: (r) =>
        r.follow_up_answer === null || r.follow_up_answer === undefined ? (
          <span className="text-ink-3"> - </span>
        ) : r.follow_up_answer ? (
          <Badge variant="accent">yes</Badge>
        ) : (
          <Badge variant="muted">no</Badge>
        ),
    },
    {
      key: "created",
      header: "Joined",
      width: 170,
      sortValue: (r) => r.createdAt,
      render: (r) => <span className="text-ink-3">{r.createdAtLabel}</span>,
    },
  ];

  return (
    <>
      <PageHeader title="Waitlist" description={`${total} signups  -  via join_waitlist()`}>
        <Button variant="secondary" size="sm" onClick={exportCsv} disabled={rows.length === 0}>
          <Download size={15} />
          Export CSV
        </Button>
      </PageHeader>

      <div className="flex flex-wrap items-center gap-3 pb-4">
        <div className="relative w-full max-w-xs">
          <Search size={15} className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-ink-3" />
          <input
            type="search"
            value={query}
            onChange={(e) => {
              setQuery(e.target.value);
              setPage(1);
            }}
            placeholder="Search email, source, variant"
            className="h-9 w-full rounded-rsm border border-line bg-surface pl-9 pr-3 text-label text-ink placeholder:text-ink-3 focus:border-accent focus:outline-none"
          />
        </div>
      </div>

      {loading && rows.length === 0 ? (
        <SkeletonRows label="Loading waitlist…" />
      ) : (
        <>
          <DataTable columns={columns} rows={rows} rowKey={(r) => r.id} virtual empty="No waitlist entries" />
          <div className="flex items-center justify-between pt-3">
            <p className="text-micro text-ink-3">
              Showing {rows.length} of {total} signups
            </p>
            <div className="flex items-center gap-2">
              <Button variant="secondary" size="sm" disabled={page <= 1} onClick={() => setPage((p) => Math.max(1, p - 1))}>
                Previous
              </Button>
              <span className="text-micro text-ink-3">Page {page}</span>
              <Button variant="secondary" size="sm" disabled={rows.length < 50} onClick={() => setPage((p) => p + 1)}>
                Next
              </Button>
            </div>
          </div>
        </>
      )}
    </>
  );
}
