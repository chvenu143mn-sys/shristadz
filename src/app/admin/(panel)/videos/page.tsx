"use client";

import { useMemo, useState } from "react";
import { PageHeader } from "@/components/admin/PageHeader";
import { DataTable, type Column } from "@/components/admin/DataTable";
import { StatusBadge } from "@/components/admin/StatusBadge";
import { Button } from "@/components/ui/Button";
import { videos, type MockVideo } from "@/lib/mock/admin";
import { Search, Play } from "lucide-react";
import { cn } from "@/utils/cn";

const filters = ["all", "published", "flagged", "removed"] as const;

export default function VideosPage() {
  const [query, setQuery] = useState("");
  const [filter, setFilter] = useState<(typeof filters)[number]>("all");

  const rows = useMemo(
    () =>
      videos.filter(
        (v) =>
          (filter === "all" || v.status === filter) &&
          (v.caption.toLowerCase().includes(query.toLowerCase()) ||
            v.creator.toLowerCase().includes(query.toLowerCase()))
      ),
    [query, filter]
  );

  const columns: Column<MockVideo>[] = [
    {
      key: "video",
      header: "Video",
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
    { key: "views", header: "Views", render: (v) => <span className="font-medium">{v.views}</span> },
    { key: "likes", header: "Likes", render: (v) => <span className="text-ink-2">{v.likes}</span> },
    {
      key: "status",
      header: "Status",
      render: (v) => (
        <div>
          <StatusBadge status={v.status} />
          {v.flagReason && <p className="pt-1 text-micro text-ink-3">{v.flagReason}</p>}
        </div>
      ),
    },
    { key: "uploaded", header: "Uploaded", render: (v) => <span className="text-ink-3">{v.uploaded}</span> },
    {
      key: "actions",
      header: "",
      render: (v) => (
        <div className="flex gap-1.5" onClick={(e) => e.stopPropagation()}>
          {v.status !== "removed" && (
            <Button variant="ghost" size="sm" className="text-like hover:text-like">
              Remove
            </Button>
          )}
          {v.status === "published" && (
            <Button variant="secondary" size="sm">
              Feature
            </Button>
          )}
        </div>
      ),
    },
  ];

  return (
    <>
      <PageHeader title="Videos" description={`${videos.length} videos on the platform`} />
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
      <DataTable columns={columns} rows={rows} rowKey={(v) => v.id} />
      <p className="pt-3 text-micro text-ink-3">Showing {rows.length} of {videos.length} videos</p>
    </>
  );
}
