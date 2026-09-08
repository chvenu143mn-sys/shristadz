"use client";

import { useCallback, useEffect, useState } from "react";
import { PageHeader } from "@/components/admin/PageHeader";
import { DataTable, type Column } from "@/components/admin/DataTable";
import { StatusBadge } from "@/components/admin/StatusBadge";
import { Button } from "@/components/ui/Button";
import { Sheet } from "@/components/ui/Sheet";
import { Search, Play } from "lucide-react";
import { cn } from "@/utils/cn";

const filters = ["all", "published", "flagged", "removed", "pending", "rejected"] as const;

type VideoRow = {
  id: string;
  caption: string;
  creator: string;
  creatorId: string;
  views: number;
  likes: number;
  status: string;
  uploaded: string;
};

export default function VideosPage() {
  const [rows, setRows] = useState<VideoRow[]>([]);
  const [total, setTotal] = useState(0);
  const [loading, setLoading] = useState(true);
  const [query, setQuery] = useState("");
  const [filter, setFilter] = useState<(typeof filters)[number]>("all");
  const [busyId, setBusyId] = useState<string | null>(null);
  const [confirmRemoveId, setConfirmRemoveId] = useState<string | null>(null);
  const [actionError, setActionError] = useState<string | null>(null);

  const load = useCallback(async () => {
    setLoading(true);
    try {
      const params = new URLSearchParams();
      if (filter !== "all") params.set("status", filter);
      if (query) params.set("q", query);
      const res = await fetch(`/api/videos?${params}`, { cache: "no-store" });
      if (res.ok) {
        const data = await res.json();
        setRows(data.videos ?? []);
        setTotal(data.total ?? 0);
      }
    } catch (err) {
      console.error(err);
    } finally {
      setLoading(false);
    }
  }, [filter, query]);

  useEffect(() => {
    const t = setTimeout(load, 250);
    return () => clearTimeout(t);
  }, [load]);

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

  const columns: Column<VideoRow>[] = [
    {
      key: "video",
      header: "Video",
      width: 280,
      render: (v) => (
        <div className="flex items-center gap-3">
          <span className="flex h-14 w-10 shrink-0 items-center justify-center rounded-rsm bg-gradient-to-b from-white/12 to-white/4">
            <Play size={14} className="text-ink-2" />
          </span>
          <div className="min-w-0">
            <p className="max-w-[220px] truncate font-medium text-ink">{v.caption}</p>
            <p className="text-micro text-ink-3">{v.creator}</p>
          </div>
        </div>
      ),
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
            <Button variant="ghost" size="sm" className="text-like hover:text-like" disabled={busyId === v.id} onClick={() => updateStatus(v.id, "REMOVED")}>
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
        <p role="alert" className="mb-3 rounded-rsm border border-like/30 bg-like/10 px-3 py-2 text-label text-like">
          {actionError}
        </p>
      )}
      <div className="flex flex-wrap items-center gap-3 pb-4">
        <div className="relative w-full max-w-xs">
          <Search size={15} className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-ink-3" />
          <input
            type="search"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Search caption or creator"
            className="h-9 w-full rounded-rsm border border-line bg-surface pl-9 pr-3 text-label text-ink placeholder:text-ink-3 focus:border-accent focus:outline-none"
          />
        </div>
        <div className="flex gap-1.5">
          {filters.map((f) => (
            <button
              key={f}
              type="button"
              onClick={() => setFilter(f)}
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
          <DataTable columns={columns} rows={rows} rowKey={(v) => v.id} virtual />
          <p className="pt-3 text-micro text-ink-3">
            Showing {rows.length} of {total} videos
          </p>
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
