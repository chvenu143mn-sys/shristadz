"use client";

import { SkeletonRows } from "@/components/admin/Skeleton";
import { useCallback, useEffect, useState } from "react";
import { PageHeader } from "@/components/admin/PageHeader";
import { DataTable, type Column } from "@/components/admin/DataTable";
import { StatusBadge } from "@/components/admin/StatusBadge";
import { Button } from "@/lib/ui/Button";
import { Avatar } from "@/lib/ui/Avatar";
import { Search } from "lucide-react";
import { cn } from "@/utils/cn";
import { reportAdminError } from "@/lib/admin-telemetry";

const filters = ["all", "unresolved", "resolved"] as const;

type SearchMissRow = {
  id: string | number;
  query: string;
  result_count: number;
  resultCount: number;
  user_id: string | null;
  userId: string | null;
  user: { id: string; name: string | null; username: string; email: string | null; image: string | null } | null;
  displayName: string;
  handle: string;
  userLabel: string | null;
  resolved: boolean;
  resolved_at: string | null;
  resolvedAt: string | null;
  created_at: string;
  createdAt: string;
  createdAtLabel: string;
};

export default function SearchMissesPage() {
  const [rows, setRows] = useState<SearchMissRow[]>([]);
  const [total, setTotal] = useState(0);
  const [loading, setLoading] = useState(true);
  const [query, setQuery] = useState("");
  const [filter, setFilter] = useState<(typeof filters)[number]>("all");
  const [busyId, setBusyId] = useState<string | number | null>(null);
  const [actionError, setActionError] = useState("");
  const [page, setPage] = useState(1);

  const load = useCallback(async () => {
    setLoading(true);
    try {
      const params = new URLSearchParams();
      if (filter === "resolved") params.set("resolved", "true");
      else if (filter === "unresolved") params.set("resolved", "false");
      else params.set("resolved", "all");
      if (query.trim()) params.set("q", query.trim());
      params.set("page", String(page));
      params.set("limit", "50");
      const res = await fetch(`/api/search-misses?${params}`, { cache: "no-store" });
      if (res.ok) {
        const data = await res.json();
        const list: SearchMissRow[] = data.misses ?? data.search_misses ?? [];
        setRows(list);
        setTotal(data.total ?? list.length);
      }
    } catch (err) {
      reportAdminError(err, "search-misses");
    } finally {
      setLoading(false);
    }
  }, [filter, query, page]);

  useEffect(() => {
    const t = setTimeout(load, 250);
    return () => clearTimeout(t);
  }, [load]);

  const toggle = useCallback(
    async (row: SearchMissRow) => {
      const nextResolved = !row.resolved;
      setBusyId(row.id);
      setActionError("");
      try {
        const res = await fetch("/api/search-misses", {
          method: "PATCH",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ id: row.id, resolved: nextResolved }),
        });
        if (!res.ok) {
          const body = await res.json().catch(() => ({}));
          setActionError(`Action failed (${res.status}): ${body?.error ?? "unknown error"}`);
          return;
        }
        await load();
      } catch (err) {
        reportAdminError(err, "search-misses");
        setActionError("Action failed. Check your connection and try again.");
      } finally {
        setBusyId(null);
      }
    },
    [load]
  );

  const columns: Column<SearchMissRow>[] = [
    {
      key: "query",
      header: "Query",
      width: 280,
      render: (r) => (
        <span className="max-w-[260px] truncate font-medium text-ink" title={r.query}>
          {r.query}
        </span>
      ),
    },
    {
      key: "result_count",
      header: "Results",
      width: 90,
      render: (r) => <span className={cn("font-medium", r.resultCount === 0 ? "text-warning" : "text-ink-2")}>{r.resultCount}</span>,
    },
    {
      key: "user",
      header: "User",
      width: 200,
      render: (r) =>
        r.user ? (
          <div className="flex items-center gap-2.5">
            <Avatar alt={r.displayName} size={28} />
            <div className="min-w-0">
              <p className="truncate text-label font-medium text-ink">{r.displayName}</p>
              <p className="truncate text-micro text-ink-3">{r.handle}</p>
            </div>
          </div>
        ) : (
          <span className="text-label text-ink-3">Anonymous</span>
        ),
    },
    {
      key: "status",
      header: "Status",
      width: 110,
      render: (r) => <StatusBadge status={r.resolved ? "resolved" : "open"} />,
    },
    {
      key: "created",
      header: "Created",
      width: 160,
      render: (r) => <span className="text-ink-3">{r.createdAtLabel}</span>,
    },
    {
      key: "actions",
      header: "",
      width: 140,
      render: (r) => (
        <Button
          variant={r.resolved ? "secondary" : "primary"}
          size="sm"
          disabled={busyId === r.id}
          onClick={(e) => {
            e.stopPropagation();
            toggle(r);
          }}
        >
          {busyId === r.id ? "Working…" : r.resolved ? "Reopen" : "Resolve"}
        </Button>
      ),
    },
  ];

  return (
    <>
      <PageHeader
        title="Search misses"
        description="Concierge discovery queue  -  queries with 0 results, via record_search_miss"
      />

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
            placeholder="Search query"
            className="h-9 w-full rounded-rsm border border-line bg-surface pl-9 pr-3 text-label text-ink placeholder:text-ink-3 focus:border-accent focus:outline-none"
          />
        </div>
        <div className="flex gap-1.5">
          {filters.map((f) => (
            <button
              key={f}
              type="button"
              onClick={() => {
                setFilter(f);
                setPage(1);
              }}
              className={cn(
                "rounded-full border px-3 py-1.5 text-micro font-medium capitalize transition-colors duration-state ease-calm",
                filter === f ? "border-accent bg-accent-soft text-accent" : "border-line bg-surface text-ink-2 hover:text-ink"
              )}
            >
              {f}
            </button>
          ))}
        </div>
      </div>

      {loading && rows.length === 0 ? (
        <SkeletonRows label="Loading search misses…" />
      ) : (
        <>
          {actionError && (
            <p role="alert" className="mb-3 rounded-rsm border border-like/20 bg-like/10 px-3 py-2 text-micro text-error">
              {actionError}
            </p>
          )}
          <DataTable columns={columns} rows={rows} rowKey={(r) => String(r.id)} virtual />
          <div className="flex items-center justify-between pt-3">
            <p className="text-micro text-ink-3">
              Showing {rows.length} of {total} misses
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
