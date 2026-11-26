"use client";

import { useCallback, useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { PageHeader } from "@/components/admin/PageHeader";
import { PriorityBadge } from "@/components/admin/PriorityBadge";
import { DataTable, type Column } from "@/components/admin/DataTable";
import { StatusBadge } from "@/components/admin/StatusBadge";
import { Button } from "@/lib/ui/Button";
import { Sheet } from "@/lib/ui/Sheet";
import { Search, Play } from "lucide-react";
import { cn } from "@/utils/cn";
import { riskPresentation, riskToneClass } from "@/lib/moderation-display";

const filters = ["all", "published", "flagged", "removed", "pending", "rejected"] as const;

type VideoRow = {
  id: string;
  caption: string;
  creator: string;
  creatorId: string;
  priority?: boolean;
  views: number;
  likes: number;
  comments?: number;
  status: string;
  uploaded: string;
  createdAt?: string | null;
  thumbnailUrl?: string | null;
  riskScore?: number;
  moderationDecision?: string | null;
  moderationReasons?: string[];
};

type BulkSkipped = { id: string; reason: string };

export default function VideosPage() {
  const router = useRouter();
  const [rows, setRows] = useState<VideoRow[]>([]);
  const [total, setTotal] = useState(0);
  const [loading, setLoading] = useState(true);
  const [query, setQuery] = useState("");
  const [filter, setFilter] = useState<(typeof filters)[number]>("all");
  const [page, setPage] = useState(1);
  const [totalPages, setTotalPages] = useState(1);
  const [hasMore, setHasMore] = useState(false);
  const [busyId, setBusyId] = useState<string | null>(null);
  const [confirmRemoveId, setConfirmRemoveId] = useState<string | null>(null);
  const [actionError, setActionError] = useState<string | null>(null);
  const [selectedRows, setSelectedRows] = useState<Set<string>>(new Set());
  const [bulkAction, setBulkAction] = useState<"PUBLISHED" | "FLAGGED" | "REMOVED" | null>(null);
  const [bulkReason, setBulkReason] = useState("");
  const [bulkBusy, setBulkBusy] = useState(false);
  const [bulkError, setBulkError] = useState<string | null>(null);
  const [bulkSkipped, setBulkSkipped] = useState<BulkSkipped[]>([]);

  const load = useCallback(async () => {
    setLoading(true);
    try {
      const params = new URLSearchParams();
      if (filter !== "all") params.set("status", filter);
      if (query) params.set("q", query);
      params.set("page", String(page));
      params.set("limit", "50");
      const res = await fetch(`/api/videos?${params}`, { cache: "no-store" });
      if (res.ok) {
        const data = await res.json();
        setRows(data.videos ?? []);
        setTotal(data.total ?? 0);
        setHasMore(data.hasMore ?? false);
        setTotalPages(Math.max(1, Math.ceil((data.total ?? 0) / 50)));
      }
    } catch (err) {
      console.error(err);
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

  const updateStatus = useCallback(
    async (id: string, status: string) => {
      if (status === "REMOVED") {
        setActionError(null);
        setConfirmRemoveId(id);
        return;
      }
      setBusyId(id);
      setActionError(null);
      try {
        const res = await fetch("/api/videos", {
          method: "PATCH",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ id, status }),
        });
        if (!res.ok) {
          const body = await res.json().catch(() => ({}));
          setActionError(`Action failed (${res.status}): ${body?.error ?? "unknown error"}`);
          return;
        }
        await load();
      } catch (err) {
        console.error(err);
        setActionError("Action failed. Check your connection and try again.");
      } finally {
        setBusyId(null);
      }
    },
    [load]
  );

  const confirmRemove = useCallback(async () => {
    const id = confirmRemoveId;
    if (!id) return;
    setConfirmRemoveId(null);
    setBusyId(id);
    setActionError(null);
    try {
      const res = await fetch("/api/videos", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ id, status: "REMOVED" }),
      });
      if (!res.ok) {
        const body = await res.json().catch(() => ({}));
        setActionError(`Action failed (${res.status}): ${body?.error ?? "unknown error"}`);
        return;
      }
      await load();
    } catch (err) {
      console.error(err);
      setActionError("Action failed. Check your connection and try again.");
    } finally {
      setBusyId(null);
    }
  }, [confirmRemoveId, load]);

  const applyBulkAction = useCallback(async () => {
    if (!bulkAction || selectedRows.size === 0 || bulkBusy) return;
    setBulkBusy(true);
    setBulkError(null);
    setBulkSkipped([]);
    try {
      const res = await fetch("/api/videos/bulk", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          ids: Array.from(selectedRows),
          status: bulkAction,
          reason: bulkReason.trim() || undefined,
        }),
      });
      if (!res.ok) {
        const body = await res.json().catch(() => ({}));
        setBulkError(`Bulk action failed (${res.status}): ${body?.error ?? "unknown error"}`);
        return;
      }
      const data = await res.json();
      await load();
      setSelectedRows(new Set());
      setBulkAction(null);
      setBulkReason("");
      // Per-item skips are surfaced, not swallowed: the old all-or-nothing path
      // reported one error for a whole batch and left the operator guessing.
      if (Array.isArray(data?.skipped) && data.skipped.length > 0) {
        setBulkSkipped(data.skipped as BulkSkipped[]);
      }
    } catch (err) {
      console.error(err);
      setBulkError("Bulk action failed. Check your connection and try again.");
    } finally {
      setBulkBusy(false);
    }
  }, [bulkAction, bulkReason, selectedRows, bulkBusy, load]);

  const columns: Column<VideoRow>[] = [
    {
      key: "video",
      header: "Video",
      width: 300,
      render: (v) => (
        <div className="flex items-center gap-3">
          {v.thumbnailUrl ? (
            /* eslint-disable-next-line @next/next/no-img-element */
            <img
              src={v.thumbnailUrl}
              alt=""
              loading="lazy"
              className="h-14 w-10 shrink-0 rounded-rsm border border-line object-cover"
            />
          ) : (
            <span className="flex h-14 w-10 shrink-0 items-center justify-center rounded-rsm bg-gradient-to-b from-white/12 to-white/4">
              <Play size={14} className="text-ink-2" />
            </span>
          )}
          <div className="min-w-0">
            <p className="max-w-[220px] truncate font-medium text-ink">{v.caption}</p>
            <p className="flex items-center gap-1.5 text-micro text-ink-3">
              <span className="truncate">{v.creator}</span>
              {v.priority && <PriorityBadge />}
            </p>
          </div>
        </div>
      ),
    },
    {
      key: "risk",
      header: "Risk",
      width: 90,
      render: (v) => {
        const risk = riskPresentation(v.riskScore, v.moderationDecision);
        const tone = riskToneClass(risk.level);
        return (
          <span className="flex items-center gap-1.5" title={risk.title}>
            {risk.scored ? (
              <span className={cn("font-semibold tabular-nums", tone)}>{risk.score}</span>
            ) : (
              <span className={cn("font-medium", tone)}>—</span>
            )}
            {v.moderationDecision === "AUTO_DUPLICATE" && (
              <span className="rounded-full bg-like/10 px-1.5 py-0.5 text-micro text-error">dup</span>
            )}
          </span>
        );
      },
    },
    { key: "views", header: "Views", width: 100, render: (v) => <span className="font-medium">{v.views.toLocaleString()}</span> },
    { key: "likes", header: "Likes", width: 100, render: (v) => <span className="text-ink-2">{v.likes.toLocaleString()}</span> },
    {
      key: "status",
      header: "Status",
      width: 110,
      render: (v) => <StatusBadge status={v.status.toLowerCase()} />,
    },
    { key: "uploaded", header: "Uploaded", width: 150, render: (v) => <span className="text-ink-3">{v.uploaded}</span> },
    {
      key: "actions",
      header: "",
      width: 170,
      render: (v) => (
        <div className="flex gap-1.5" onClick={(e) => e.stopPropagation()}>
          {v.status !== "removed" && (
            <Button variant="ghost" size="sm" className="text-error hover:text-error" disabled={busyId === v.id} onClick={() => updateStatus(v.id, "REMOVED")}>
              {busyId === v.id ? "Working…" : "Remove"}
            </Button>
          )}
          {v.status === "published" && (
            <Button variant="secondary" size="sm" disabled={busyId === v.id} onClick={() => updateStatus(v.id, "FLAGGED")}>
              {busyId === v.id ? "Working…" : "Flag"}
            </Button>
          )}
          {v.status !== "published" && v.status !== "removed" && (
            <Button variant="secondary" size="sm" disabled={busyId === v.id} onClick={() => updateStatus(v.id, "PUBLISHED")}>
              {busyId === v.id ? "Working…" : "Approve"}
            </Button>
          )}
        </div>
      ),
    },
  ];

  return (
    <>
      <PageHeader title="Videos" description={`${total} videos on the platform`} />
      {actionError && (
        <p role="alert" className="mb-3 rounded-rsm border border-like/30 bg-like/10 px-3 py-2 text-label text-error">
          {actionError}
        </p>
      )}
      <div className="flex flex-wrap items-center gap-3 pb-4">
        <div className="relative w-full max-w-xs">
          <Search size={15} className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-ink-3" />
          <input
            type="search"
            value={query}
            onChange={(e) => setQueryAndReset(e.target.value)}
            placeholder="Search caption or creator"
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
      {loading && rows.length === 0 ? (
        <p className="py-12 text-center text-micro text-ink-3">Loading videos…</p>
      ) : (
        <>
          {selectedRows.size > 0 && (
            <div className="mb-3 rounded-rsm border border-line bg-surface-2 p-3">
              <div className="flex items-center justify-between">
                <span className="text-label text-ink">{selectedRows.size} video(s) selected</span>
                <div className="flex items-center gap-2">
                  <select
                    value={bulkAction ?? ""}
                    onChange={(e) => setBulkAction(e.target.value ? (e.target.value as any) : null)}
                    className="rounded-rsm border border-line bg-surface px-2.5 py-1 text-micro text-ink"
                  >
                    <option value="">Bulk action…</option>
                    <option value="PUBLISHED">Approve</option>
                    <option value="FLAGGED">Flag</option>
                    <option value="REMOVED">Remove</option>
                  </select>
                  <Button
                    variant="primary"
                    size="sm"
                    disabled={!bulkAction || selectedRows.size === 0 || bulkBusy}
                    onClick={applyBulkAction}
                  >
                    {bulkBusy ? "Applying…" : "Apply"}
                  </Button>
                  <Button variant="ghost" size="sm" onClick={() => setSelectedRows(new Set())}>
                    Clear
                  </Button>
                </div>
              </div>
              {bulkAction === "REMOVED" && (
                <input
                  value={bulkReason}
                  onChange={(e) => setBulkReason(e.target.value)}
                  placeholder="Removal reason shown to each creator (recommended)"
                  maxLength={500}
                  className="mt-2 h-9 w-full rounded-rsm border border-line bg-surface px-2.5 text-micro text-ink placeholder:text-ink-3 focus:border-accent focus:outline-none"
                />
              )}
              {bulkError && (
                <p role="alert" className="mt-2 text-micro text-error">{bulkError}</p>
              )}
              {bulkSkipped.length > 0 && (
                <div className="mt-2 rounded-rsm bg-warning/10 p-2">
                  <p className="text-micro text-warning">
                    {bulkSkipped.length} video(s) were not changed:
                  </p>
                  <ul className="mt-1 space-y-0.5">
                    {bulkSkipped.slice(0, 5).map((item) => (
                      <li key={item.id} className="text-micro text-ink-2">
                        {item.id.slice(0, 8)}… — {item.reason}
                      </li>
                    ))}
                    {bulkSkipped.length > 5 && (
                      <li className="text-micro text-ink-3">and {bulkSkipped.length - 5} more</li>
                    )}
                  </ul>
                </div>
              )}
            </div>
          )}
          <DataTable
            columns={columns}
            rows={rows}
            rowKey={(v) => v.id}
            virtual
            selectable
            selectedRows={selectedRows}
            onSelectionChange={setSelectedRows}
            onRowClick={(v) => router.push(`/videos/${v.id}`)}
            rowHeight={88}
          />
          <div className="flex flex-wrap items-center justify-between gap-3 pt-3">
            <p className="text-micro text-ink-3">
              Showing {rows.length} of {total} videos {totalPages > 1 ? `· page ${page} of ${totalPages}` : ""}
            </p>
            {totalPages > 1 && (
              <div className="flex gap-1.5">
                <Button variant="secondary" size="sm" disabled={page <= 1 || loading} onClick={() => setPage((p) => Math.max(1, p - 1))}>
                  Previous
                </Button>
                <Button
                  variant="secondary"
                  size="sm"
                  disabled={!hasMore || loading}
                  onClick={() => setPage((p) => Math.min(totalPages, p + 1))}
                >
                  Next
                </Button>
              </div>
            )}
          </div>
        </>
      )}
      <Sheet open={confirmRemoveId !== null} onOpenChange={(open) => { if (!open) setConfirmRemoveId(null); }}>
        <div className="p-6">
          <h2 className="text-headline text-ink">Remove this video?</h2>
          <p className="mt-2 text-body text-ink-2">This hides it from the app. You can approve it again later.</p>
          <div className="mt-5 flex justify-end gap-2">
            <Button variant="secondary" size="sm" onClick={() => setConfirmRemoveId(null)}>
              Cancel
            </Button>
            <Button variant="primary" size="sm" disabled={busyId !== null} onClick={confirmRemove}>
              Remove video
            </Button>
          </div>
        </div>
      </Sheet>
    </>
  );
}
