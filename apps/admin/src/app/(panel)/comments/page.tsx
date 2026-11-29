"use client";

import { SkeletonRows } from "@/components/admin/Skeleton";
import { useCallback, useEffect, useState } from "react";
import { PageHeader } from "@/components/admin/PageHeader";
import { DataTable, type Column } from "@/components/admin/DataTable";
import { StatusBadge } from "@/components/admin/StatusBadge";
import { Avatar } from "@/lib/ui/Avatar";
import { Button } from "@/lib/ui/Button";
import { Sheet } from "@/lib/ui/Sheet";
import { Search, Trash2, RotateCcw } from "lucide-react";
import { cn } from "@/utils/cn";
import { reportAdminError } from "@/lib/admin-telemetry";

const filters = ["all", "active", "deleted"] as const;

type CommentRow = {
  id: string;
  text: string;
  createdAt: string;
  deletedAt: string | null;
  status: string;
  date: string;
  user: {
    id: string;
    name: string;
    username: string;
    handle: string;
    image: string | null;
    isVerified: boolean;
  } | null;
  video: {
    id: string;
    title: string;
    description: string;
    thumbnailUrl: string | null;
  } | null;
  videoId: string;
  userId: string;
};

export default function CommentsPage() {
  const [rows, setRows] = useState<CommentRow[]>([]);
  const [total, setTotal] = useState(0);
  const [loading, setLoading] = useState(true);
  const [query, setQuery] = useState("");
  const [filter, setFilter] = useState<(typeof filters)[number]>("all");
  const [page, setPage] = useState(1);
  const [totalPages, setTotalPages] = useState(1);
  const [busyId, setBusyId] = useState<string | null>(null);
  const [error, setError] = useState("");
  const [actionError, setActionError] = useState("");
  const [pendingDelete, setPendingDelete] = useState<CommentRow | null>(null);
  const [selectedRows, setSelectedRows] = useState<Set<string>>(new Set());
  const [bulkAction, setBulkAction] = useState<"delete" | "restore" | null>(null);
  const [bulkBusy, setBulkBusy] = useState(false);
  const [bulkError, setBulkError] = useState("");

  const load = useCallback(async () => {
    setLoading(true);
    setError("");
    try {
      const params = new URLSearchParams();
      if (filter !== "all") params.set("status", filter);
      else params.set("status", "all");
      if (query.trim()) params.set("q", query.trim());
      params.set("page", String(page));
      params.set("limit", "50");
      const res = await fetch(`/api/comments?${params.toString()}`, { cache: "no-store" });
      if (!res.ok) {
        const body = await res.json().catch(() => ({}));
        throw new Error(body?.error ?? `Request failed (${res.status})`);
      }
      const data = await res.json();
      setRows(data.comments ?? []);
      setTotal(data.total ?? 0);
      setTotalPages(data.totalPages ?? 1);
    } catch (err) {
      reportAdminError(err, "comments");
      setError(err instanceof Error ? err.message : "Failed to load comments");
    } finally {
      setLoading(false);
    }
  }, [filter, query, page]);

  useEffect(() => {
    const t = setTimeout(load, 250);
    return () => clearTimeout(t);
  }, [load]);

  const setFilterAndReset = useCallback((f: (typeof filters)[number]) => {
    setFilter(f);
    setPage(1);
  }, []);

  const setQueryAndReset = useCallback((q: string) => {
    setQuery(q);
    setPage(1);
  }, []);

  const softDelete = useCallback(
    async (id: string) => {
      setBusyId(id);
      setActionError("");
      try {
        const res = await fetch("/api/comments", {
          method: "DELETE",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ id }),
        });
        if (!res.ok) {
          const body = await res.json().catch(() => ({}));
          setActionError(`Delete failed (${res.status}): ${body?.error ?? "unknown error"}`);
          return;
        }
        setPendingDelete(null);
        await load();
      } catch (err) {
        reportAdminError(err, "comments");
        setActionError("Delete failed. Check your connection and try again.");
      } finally {
        setBusyId(null);
      }
    },
    [load]
  );

  const restore = useCallback(
    async (id: string) => {
      setBusyId(id);
      setActionError("");
      try {
        const res = await fetch("/api/comments", {
          method: "PATCH",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ id, action: "restore" }),
        });
        if (!res.ok) {
          const body = await res.json().catch(() => ({}));
          setActionError(`Restore failed (${res.status}): ${body?.error ?? "unknown error"}`);
          return;
        }
        await load();
      } catch (err) {
        reportAdminError(err, "comments");
        setActionError("Restore failed. Check your connection and try again.");
      } finally {
        setBusyId(null);
      }
    },
    [load]
  );

  const applyBulkCommentAction = useCallback(async () => {
    if (!bulkAction || selectedRows.size === 0 || bulkBusy) return;
    setBulkBusy(true);
    setBulkError("");
    try {
      const res = await fetch("/api/comments/bulk", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ ids: Array.from(selectedRows), action: bulkAction }),
      });
      if (!res.ok) {
        const body = await res.json().catch(() => ({}));
        setBulkError(`Bulk action failed (${res.status}): ${body?.error ?? "unknown error"}`);
        return;
      }
      await load();
      setSelectedRows(new Set());
      setBulkAction(null);
    } catch (err) {
      reportAdminError(err, "comments");
      setBulkError("Bulk action failed. Check your connection and try again.");
    } finally {
      setBulkBusy(false);
    }
  }, [bulkAction, selectedRows, bulkBusy, load]);

  const columns: Column<CommentRow>[] = [
    {
      key: "user",
      header: "User",
      width: 180,
      render: (c) => (
        <div className="flex items-center gap-2.5">
          <Avatar src={c.user?.image ?? undefined} alt={c.user?.name ?? "User"} size={32} />
          <div className="min-w-0">
            <p className="truncate font-medium text-ink">{c.user?.name ?? "Unknown"}</p>
            <p className="truncate text-micro text-ink-3">{c.user?.handle ?? c.userId.slice(0, 8)}</p>
          </div>
        </div>
      ),
    },
    {
      key: "text",
      header: "Comment",
      width: 320,
      render: (c) => (
        <p className="max-w-[300px] truncate text-ink-2" title={c.text}>
          {c.text}
        </p>
      ),
    },
    {
      key: "video",
      header: "Video",
      width: 220,
      render: (c) => (
        <div className="min-w-0">
          <p className="max-w-[200px] truncate font-medium text-ink">{c.video?.title ?? c.videoId.slice(0, 8)}</p>
          <p className="truncate text-micro text-ink-3">{c.videoId}</p>
        </div>
      ),
    },
    {
      key: "status",
      header: "Status",
      width: 110,
      render: (c) => <StatusBadge status={c.status} />,
    },
    { key: "date", header: "Date", width: 130, render: (c) => <span className="text-ink-3">{c.date}</span> },
    {
      key: "actions",
      header: "",
      width: 160,
      render: (c) => (
        <div className="flex gap-1.5" onClick={(e) => e.stopPropagation()}>
          {c.status === "active" ? (
            <Button
              variant="ghost"
              size="sm"
              className="text-error hover:text-error"
              disabled={busyId === c.id}
              onClick={() => {
                setActionError("");
                setPendingDelete(c);
              }}
            >
              <Trash2 size={14} />
              {busyId === c.id ? "Working…" : "Delete"}
            </Button>
          ) : (
            <Button variant="secondary" size="sm" disabled={busyId === c.id} onClick={() => restore(c.id)}>
              <RotateCcw size={14} />
              {busyId === c.id ? "Working…" : "Restore"}
            </Button>
          )}
        </div>
      ),
    },
  ];

  return (
    <>
      <PageHeader title="Comments" description={`${total} comments in moderation queue`} />
      <div className="flex flex-wrap items-center gap-3 pb-4">
        <div className="relative w-full max-w-xs">
          <Search size={15} className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-ink-3" />
          <input
            type="search"
            value={query}
            onChange={(e) => setQueryAndReset(e.target.value)}
            placeholder="Search comment text"
            className="h-9 w-full rounded-rsm border border-line bg-surface pl-9 pr-3 text-label text-ink placeholder:text-ink-3 focus:border-accent focus:outline-none"
          />
        </div>
        <div className="flex gap-1.5">
          {filters.map((f) => (
            <button
              key={f}
              type="button"
              onClick={() => setFilterAndReset(f)}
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
      {error && (
        <p role="alert" className="mb-3 rounded-rsm border border-like/20 bg-like/10 px-3 py-2 text-micro text-error">
          {error}
        </p>
      )}
      {actionError && (
        <p role="alert" className="mb-3 rounded-rsm border border-like/20 bg-like/10 px-3 py-2 text-micro text-error">
          {actionError}
        </p>
      )}
      {loading && rows.length === 0 ? (
        <SkeletonRows label="Loading comments…" />
      ) : (
        <>
          {selectedRows.size > 0 && (
            <div className="mb-3 rounded-rsm border border-line bg-surface-2 p-3">
              <div className="flex items-center justify-between">
                <span className="text-label text-ink">{selectedRows.size} comment(s) selected</span>
                <div className="flex items-center gap-2">
                  <select
                    value={bulkAction ?? ""}
                    onChange={(e) => setBulkAction(e.target.value ? (e.target.value as any) : null)}
                    className="rounded-rsm border border-line bg-surface px-2.5 py-1 text-micro text-ink"
                  >
                    <option value="">Bulk action…</option>
                    <option value="delete">Delete</option>
                    <option value="restore">Restore</option>
                  </select>
                  <Button
                    variant="primary"
                    size="sm"
                    disabled={!bulkAction || selectedRows.size === 0 || bulkBusy}
                    onClick={applyBulkCommentAction}
                  >
                    {bulkBusy ? "Applying…" : "Apply"}
                  </Button>
                  <Button variant="ghost" size="sm" onClick={() => setSelectedRows(new Set())}>
                    Clear
                  </Button>
                </div>
              </div>
              {bulkError && (
                <p role="alert" className="mt-2 text-micro text-error">{bulkError}</p>
              )}
            </div>
          )}
          <DataTable columns={columns} rows={rows} rowKey={(c) => c.id} virtual
            selectable
            selectedRows={selectedRows}
            onSelectionChange={setSelectedRows}
          />
          <div className="flex flex-wrap items-center justify-between gap-3 pt-3">
            <p className="text-micro text-ink-3">
              Showing {rows.length} of {total} comments {totalPages > 1 ? `· page ${page} of ${totalPages}` : ""}
            </p>
            {totalPages > 1 && (
              <div className="flex gap-1.5">
                <Button variant="secondary" size="sm" disabled={page <= 1 || loading} onClick={() => setPage((p) => Math.max(1, p - 1))}>
                  Previous
                </Button>
                <Button
                  variant="secondary"
                  size="sm"
                  disabled={page >= totalPages || loading}
                  onClick={() => setPage((p) => Math.min(totalPages, p + 1))}
                >
                  Next
                </Button>
              </div>
            )}
          </div>
        </>
      )}
      <Sheet open={pendingDelete !== null} onOpenChange={(open) => { if (!open) setPendingDelete(null); }}>
        <div style={{ padding: 20 }}>
          <h2 style={{ margin: 0, fontSize: 16, fontWeight: 700 }}>Delete this comment?</h2>
          <p className="text-micro text-ink-2" style={{ marginTop: 8 }}>
            It will be hidden from the app. This can be restored later.
          </p>
          {pendingDelete && (
            <p className="text-micro text-ink-3" style={{ marginTop: 8, overflow: "hidden", textOverflow: "ellipsis", display: "-webkit-box", WebkitLineClamp: 2, WebkitBoxOrient: "vertical" }}>
              “{pendingDelete.text}”
            </p>
          )}
          {actionError && (
            <p role="alert" className="mt-2 text-micro text-error">{actionError}</p>
          )}
          <div style={{ display: "flex", gap: 10, marginTop: 16 }}>
            <Button variant="secondary" size="md" fullWidth onClick={() => setPendingDelete(null)}>
              Keep
            </Button>
            <Button
              variant="primary"
              size="md"
              fullWidth
              className="bg-like text-white hover:brightness-110"
              disabled={pendingDelete !== null && busyId === pendingDelete.id}
              onClick={() => { if (pendingDelete) softDelete(pendingDelete.id); }}
            >
              {pendingDelete !== null && busyId === pendingDelete.id ? "Deleting…" : "Delete"}
            </Button>
          </div>
        </div>
      </Sheet>
    </>
  );
}
