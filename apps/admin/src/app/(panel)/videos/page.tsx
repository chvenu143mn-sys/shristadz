"use client";

import { SkeletonRows } from "@/components/admin/Skeleton";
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
import { adminMutate, mutationMessage } from "@/lib/admin-fetch";
import { AdminLoadError } from "@/components/admin/AdminLoadError";
import { reportAdminError } from "@/lib/admin-telemetry";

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
  const [loadError, setLoadError] = useState(false);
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
  const [confirmBulkRemove, setConfirmBulkRemove] = useState(false);

  const load = useCallback(async () => {
    setLoading(true);
    setLoadError(false);
    try {
      const params = new URLSearchParams();
      if (filter !== "all") params.set("status", filter);
      if (query) params.set("q", query);
      params.set("page", String(page));
      params.set("limit", "50");
      const res = await fetch(`/api/videos?${params}`, { cache: "no-store" });
      if (!res.ok) {
        setLoadError(true);
        return;
      }
      const data = await res.json();
      setRows(data.videos ?? []);
      setTotal(data.total ?? 0);
      setHasMore(data.hasMore ?? false);
      setTotalPages(Math.max(1, Math.ceil((data.total ?? 0) / 50)));
    } catch (err) {
      reportAdminError(err, "videos");
      setLoadError(true);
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
        await adminMutate("/api/videos", {
          method: "PATCH",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ id, status }),
        });
        await load();
      } catch (err) {
        setActionError(mutationMessage(err, "Action failed."));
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
      await adminMutate("/api/videos", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ id, status: "REMOVED" }),
      });
      await load();
    } catch (err) {
      setActionError(mutationMessage(err, "Action failed."));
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
      const data = await adminMutate<{ skipped?: BulkSkipped[] }>("/api/videos/bulk", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          ids: Array.from(selectedRows),
          status: bulkAction,
          reason: bulkReason.trim() || undefined,
        }),
      });
      await load();
      setSelectedRows(new Set());
      setBulkAction(null);
      setBulkReason("");
      // Per-item skips are surfaced, not swallowed: the old all-or-nothing path
      // reported one error for a whole batch and left the operator guessing.
      if (Array.isArray(data?.skipped) && data.skipped.length > 0) {
        setBulkSkipped(data.skipped);
      }
    } catch (err) {
      setBulkError(mutationMessage(err, "Bulk action failed."));
    } finally {
      setBulkBusy(false);
    }
  }, [bulkAction, bulkReason, selectedRows, bulkBusy, load]);

  // Bulk approve/flag are reversible; removing N videos is not, and single-row
  // remove already confirms. Same action must not be easier in bulk.
  const requestBulkApply = useCallback(() => {
    if (bulkAction === "REMOVED") {
      setConfirmBulkRemove(true);
      return;
    }
    void applyBulkAction();
  }, [bulkAction, applyBulkAction]);

  const columns: Column<VideoRow>[] = [
    {
      key: "video",
      header: "Video",
      width: 300,
      sortValue: (v) => v.caption,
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
      sortValue: (v) => v.riskScore ?? null,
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
    { key: "views", header: "Views", width: 100, sortValue: (v) => v.views, render: (v) => <span className="font-medium">{v.views.toLocaleString()}</span> },
    { key: "likes", header: "Likes", width: 100, sortValue: (v) => v.likes, render: (v) => <span className="text-ink-2">{v.likes.toLocaleString()}</span> },
    {
      key: "status",
      header: "Status",
      width: 110,
      sortValue: (v) => v.status,
      render: (v) => <StatusBadge status={v.status.toLowerCase()} />,
    },
    {
      key: "uploaded",
      header: "Uploaded",
      width: 150,
      sortValue: (v) => v.createdAt ?? null,
      render: (v) => <span className="text-ink-3">{v.uploaded}</span>,
    },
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
      {loadError ? (
        <AdminLoadError title="Couldn't load videos" onRetry={() => void load()} />
      ) : loading && rows.length === 0 ? (
        <SkeletonRows label="Loading videos…" />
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
                    onClick={requestBulkApply}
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
      <Sheet open={confirmBulkRemove} onOpenChange={(open) => { if (!open) setConfirmBulkRemove(false); }}>
        <div className="p-6">
          <h2 className="text-headline text-ink">Remove {selectedRows.size} video(s)?</h2>
          <p className="mt-2 text-body text-ink-2">
            They will be hidden from the app for everyone. You can approve them again later, but
            creators see the removal immediately.
          </p>
          <div className="mt-5 flex justify-end gap-2">
            <Button variant="secondary" size="sm" onClick={() => setConfirmBulkRemove(false)}>
              Cancel
            </Button>
            <Button
              variant="primary"
              size="sm"
              disabled={bulkBusy}
              onClick={() => {
                setConfirmBulkRemove(false);
                void applyBulkAction();
              }}
            >
              {bulkBusy ? "Removing…" : "Remove videos"}
            </Button>
          </div>
        </div>
      </Sheet>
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
