"use client";

import { SkeletonCards } from "@/components/admin/Skeleton";
import { useCallback, useEffect, useState } from "react";
import { PageHeader } from "@/components/admin/PageHeader";
import { DataTable, type Column } from "@/components/admin/DataTable";
import { StatCard } from "@/components/admin/StatCard";
import { Button } from "@/lib/ui/Button";
import { Badge } from "@/lib/ui/Badge";
import { Search, Play } from "lucide-react";
import { cn } from "@/utils/cn";
import { reportAdminError } from "@/lib/admin-telemetry";

type IntentRow = {
  videoId: string;
  id: string;
  title: string;
  creator: string;
  creatorUsername: string | null;
  views: number;
  productOpens: number;
  storeClicks: number;
  impressions: number;
  couponCopies: number;
  likes: number;
  saves: number;
  shares: number;
  comments: number;
  ctr: number;
  ctrLabel: string;
  openRate: number;
  openRateLabel: string;
  watchAvgPct: number;
  watchCount: number;
  totalEvents: number;
};

type Totals = {
  views: number;
  productOpens: number;
  storeClicks: number;
  impressions: number;
  couponCopies: number;
  likes: number;
  productCtr: number;
  productCtrReady: boolean;
  openRate: number;
  total: number;
};

export default function IntentPage() {
  const [rows, setRows] = useState<IntentRow[]>([]);
  const [total, setTotal] = useState(0);
  const [totals, setTotals] = useState<Totals | null>(null);
  const [loading, setLoading] = useState(true);
  const [q, setQ] = useState("");
  const [page, setPage] = useState(1);
  const [error, setError] = useState("");

  const load = useCallback(async () => {
    setLoading(true);
    setError("");
    try {
      const params = new URLSearchParams();
      if (q.trim()) params.set("q", q.trim());
      params.set("page", String(page));
      params.set("limit", "50");
      const res = await fetch(`/api/intent?${params}`, { cache: "no-store" });
      if (res.ok) {
        const data = await res.json();
        const list: IntentRow[] = data.funnel ?? data.videos ?? [];
        setRows(list);
        setTotal(data.total ?? list.length);
        setTotals(data.totals ?? null);
      } else {
        setError("Could not load intent funnel.");
      }
    } catch (err) {
      reportAdminError(err, "intent");
      setError("Could not load intent funnel. Check your connection and try again.");
    } finally {
      setLoading(false);
    }
  }, [q, page]);

  useEffect(() => {
    const t = setTimeout(load, 250);
    return () => clearTimeout(t);
  }, [load]);

  const columns: Column<IntentRow>[] = [
    {
      key: "video",
      header: "Video",
      width: 280,
      render: (r) => (
        <div className="flex items-center gap-3">
          <span className="flex h-10 w-7 shrink-0 items-center justify-center rounded-rsm bg-gradient-to-b from-white/12 to-white/4">
            <Play size={12} className="text-ink-2" />
          </span>
          <div className="min-w-0">
            <p className="max-w-[200px] truncate font-medium text-ink" title={r.title}>
              {r.title}
            </p>
            <p className="truncate text-micro text-ink-3" title={r.creator}>
              {r.creator}
              {r.creatorUsername ? ` · @${r.creatorUsername}` : ""}
            </p>
          </div>
        </div>
      ),
    },
    {
      key: "views",
      header: "Views",
      width: 90,
      render: (r) => <span className="font-medium text-ink">{r.views.toLocaleString()}</span>,
    },
    {
      key: "impressions",
      header: "Impressions",
      width: 110,
      render: (r) => <span className="text-ink-2">{r.impressions}</span>,
    },
    {
      key: "productOpens",
      header: "Product opens",
      width: 120,
      render: (r) => <span className="text-ink-2">{r.productOpens}</span>,
    },
    {
      key: "storeClicks",
      header: "Store clicks",
      width: 110,
      render: (r) => <span className="font-medium text-ink">{r.storeClicks}</span>,
    },
    {
      key: "couponCopies",
      header: "Coupon copies",
      width: 120,
      render: (r) => <span className="text-ink-2">{r.couponCopies}</span>,
    },
    {
      key: "ctr",
      header: "Product CTR",
      width: 100,
      render: (r) => (
        <Badge variant={r.ctr > 5 ? "accent" : "muted"}>
          {r.ctrLabel}
        </Badge>
      ),
    },
    {
      key: "openRate",
      header: "Open rate",
      width: 100,
      render: (r) => <span className={cn("text-micro", r.openRate > 10 ? "text-accent" : "text-ink-2")}>{r.openRateLabel}</span>,
    },
    {
      key: "watch",
      header: "Watch avg",
      width: 100,
      render: (r) => (
        <span className="text-ink-2">
          {r.watchAvgPct ? `${r.watchAvgPct}%` : " - "}
          {r.watchCount ? <span className="text-micro text-ink-3"> · {r.watchCount}</span> : null}
        </span>
      ),
    },
    {
      key: "total",
      header: "Events",
      width: 90,
      render: (r) => <span className="text-ink-3">{r.totalEvents}</span>,
    },
  ];

  return (
    <>
      <PageHeader
        title="Intent funnel"
        description="interaction_events + watch_progress  -  views, product opens, store clicks, coupon copies per video"
      />

      {error && (
        <div className="mb-4 flex flex-wrap items-center justify-between gap-3 rounded-rmd border border-line bg-surface p-4" role="alert">
          <p className="text-label text-ink">{error}</p>
          <Button variant="secondary" size="sm" onClick={() => void load()}>Retry</Button>
        </div>
      )}

      <div className="grid grid-cols-2 gap-3 pb-6 lg:grid-cols-5">
        <StatCard label="Views (sample)" value={totals ? String(totals.views) : " - "} />
        <StatCard label="Product opens" value={totals ? String(totals.productOpens) : " - "} />
        <StatCard label="Store clicks" value={totals ? String(totals.storeClicks) : " - "} />
        <StatCard label="Product CTR" value={totals ? (totals.productCtrReady ? `${totals.productCtr}%` : " - ") : " - "} delta={totals ? `${totals.openRate}% open` : undefined} />
        <StatCard label="Coupon copies" value={totals ? String(totals.couponCopies) : " - "} />
      </div>

      <div className="flex flex-wrap items-center gap-3 pb-4">
        <div className="relative w-full max-w-sm">
          <Search size={15} className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-ink-3" />
          <input
            type="search"
            value={q}
            onChange={(e) => {
              setQ(e.target.value);
              setPage(1);
            }}
            placeholder="Search video, creator"
            className="h-9 w-full rounded-rsm border border-line bg-surface pl-9 pr-3 text-label text-ink placeholder:text-ink-3 focus:border-accent focus:outline-none"
          />
        </div>
        <p className="text-micro text-ink-3">All-time aggregation of interaction_events · watch_progress avg pct</p>
      </div>

      {loading && rows.length === 0 ? (
        <SkeletonCards label="Loading funnel…" />
      ) : (
        <>
          <DataTable columns={columns} rows={rows} rowKey={(r) => r.videoId} virtual empty="No intent events yet  -  emit view / product_open / store_click via record_events_batch" />
          <div className="flex items-center justify-between pt-3">
            <p className="text-micro text-ink-3">
              Showing {rows.length} of {total} videos · sorted by views desc
            </p>
            <div className="flex items-center gap-2">
              <button
                type="button"
                disabled={page <= 1}
                onClick={() => setPage((p) => Math.max(1, p - 1))}
                className="rounded-rsm border border-line bg-surface px-3 py-1.5 text-micro font-medium text-ink-2 hover:text-ink disabled:opacity-40"
              >
                Previous
              </button>
              <span className="text-micro text-ink-3">Page {page}</span>
              <button
                type="button"
                disabled={page * 50 >= total}
                onClick={() => setPage((p) => p + 1)}
                className="rounded-rsm border border-line bg-surface px-3 py-1.5 text-micro font-medium text-ink-2 hover:text-ink disabled:opacity-40"
              >
                Next
              </button>
            </div>
          </div>
        </>
      )}
    </>
  );
}
