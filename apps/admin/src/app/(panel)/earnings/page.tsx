"use client";

import { useCallback, useEffect, useState } from "react";
import { PageHeader } from "@/components/admin/PageHeader";
import { DataTable, type Column } from "@/components/admin/DataTable";
import { StatusBadge } from "@/components/admin/StatusBadge";
import { Badge } from "@/components/ui/Badge";
import { Button } from "@/components/ui/Button";
import { cn } from "@/utils/cn";

const statusFilters = ["all", "pending", "confirmed", "paid", "reversed"] as const;
const eventFilters = ["all", "store_click", "product_open", "bonus", "payout"] as const;

type EarningRow = {
  id: string;
  creatorId: string;
  creator: {
    id: string;
    name: string;
    username: string;
    image: string | null;
    isVerified: boolean;
  };
  videoId: string | null;
  productLinkId: string | null;
  eventType: string;
  amountPaise: number;
  amount: string;
  status: string;
  rawStatus: string;
  createdAt: string;
  rawCreatedAt: string;
};

export default function EarningsPage() {
  const [rows, setRows] = useState<EarningRow[]>([]);
  const [total, setTotal] = useState(0);
  const [loading, setLoading] = useState(true);
  const [status, setStatus] = useState<(typeof statusFilters)[number]>("all");
  const [eventType, setEventType] = useState<(typeof eventFilters)[number]>("all");
  const [page, setPage] = useState(1);
  const [busyId, setBusyId] = useState<string | null>(null);

  const load = useCallback(async () => {
    setLoading(true);
    try {
      const params = new URLSearchParams();
      if (status !== "all") params.set("status", status);
      if (eventType !== "all") params.set("event_type", eventType);
      params.set("page", String(page));
      params.set("limit", "50");
      const res = await fetch(`/api/earnings?${params}`, { cache: "no-store" });
      if (res.ok) {
        const data = await res.json();
        setRows(data.earnings ?? []);
        setTotal(data.total ?? 0);
      } else {
        const body = await res.json().catch(() => ({}));
        console.error("Earnings fetch failed:", body);
      }
    } catch (err) {
      console.error(err);
    } finally {
      setLoading(false);
    }
  }, [status, eventType, page]);

  useEffect(() => {
    const t = setTimeout(load, 250);
    return () => clearTimeout(t);
  }, [load]);

  const updateStatus = useCallback(
    async (id: string, nextStatus: string) => {
      if (nextStatus === "REVERSED" && !confirm("Reverse this earning? This cannot be undone.")) return;
      if (nextStatus === "PAID" && !confirm("Mark this earning as PAID?")) return;
      setBusyId(id);
      try {
        const res = await fetch("/api/earnings", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ id, status: nextStatus }),
        });
        if (!res.ok) {
          const body = await res.json().catch(() => ({}));
          alert(`Action failed (${res.status}): ${body?.error ?? "unknown error"}`);
          return;
        }
        await load();
      } catch (err) {
        console.error(err);
        alert("Action failed. Check your connection and try again.");
      } finally {
        setBusyId(null);
      }
    },
    [load]
  );

  const columns: Column<EarningRow>[] = [
    {
      key: "creator",
      header: "Creator",
      width: 200,
      render: (r) => (
        <div className="min-w-0">
          <p className="truncate font-medium text-ink">{r.creator.name}</p>
          <p className="truncate text-micro text-ink-3">@{r.creator.username || r.creatorId.slice(0, 8)}</p>
        </div>
      ),
    },
    {
      key: "event",
      header: "Event",
      width: 130,
      render: (r) => <Badge variant="muted">{r.eventType}</Badge>,
    },
    {
      key: "amount",
      header: "Amount",
      width: 110,
      render: (r) => <span className="font-medium text-ink">{r.amount}</span>,
    },
    {
      key: "status",
      header: "Status",
      width: 110,
      render: (r) => <StatusBadge status={r.status} />,
    },
    {
      key: "video",
      header: "Video / Product",
      width: 170,
      render: (r) => (
        <div className="min-w-0 text-micro text-ink-2">
          {r.videoId ? <p className="truncate">vid: {r.videoId.slice(0, 8)}…</p> : <p className="text-ink-3">—</p>}
          {r.productLinkId ? <p className="truncate text-ink-3">prod: {r.productLinkId.slice(0, 8)}…</p> : null}
        </div>
      ),
    },
    {
      key: "created",
      header: "Created",
      width: 130,
      render: (r) => <span className="text-ink-3">{r.createdAt}</span>,
    },
    {
      key: "actions",
      header: "",
      width: 210,
      render: (r) => (
        <div className="flex gap-1.5" onClick={(e) => e.stopPropagation()}>
          {r.rawStatus === "PENDING" && (
            <>
              <Button variant="secondary" size="sm" disabled={busyId === r.id} onClick={() => updateStatus(r.id, "CONFIRMED")}>
                {busyId === r.id ? "Working…" : "Confirm"}
              </Button>
              <Button variant="ghost" size="sm" className="text-like hover:text-like" disabled={busyId === r.id} onClick={() => updateStatus(r.id, "REVERSED")}>
                {busyId === r.id ? "Working…" : "Reverse"}
              </Button>
            </>
          )}
          {r.rawStatus === "CONFIRMED" && (
            <>
              <Button variant="secondary" size="sm" disabled={busyId === r.id} onClick={() => updateStatus(r.id, "PAID")}>
                {busyId === r.id ? "Working…" : "Mark paid"}
              </Button>
              <Button variant="ghost" size="sm" className="text-like hover:text-like" disabled={busyId === r.id} onClick={() => updateStatus(r.id, "REVERSED")}>
                {busyId === r.id ? "Working…" : "Reverse"}
              </Button>
            </>
          )}
          {(r.rawStatus === "PAID" || r.rawStatus === "REVERSED") && <span className="text-micro text-ink-3">—</span>}
        </div>
      ),
    },
  ];

  return (
    <>
      <PageHeader title="Creator earnings" description={`${total} earnings records`} />

      <div className="flex flex-col gap-3 pb-4">
        <div className="flex flex-wrap items-center gap-2">
          <span className="text-micro font-medium text-ink-3">Status:</span>
          <div className="flex flex-wrap gap-1.5">
            {statusFilters.map((f) => (
              <button
                key={f}
                type="button"
                onClick={() => {
                  setStatus(f);
                  setPage(1);
                }}
                className={cn(
                  "rounded-full border px-3 py-1.5 text-micro font-medium capitalize transition-colors duration-state ease-calm",
                  status === f ? "border-accent bg-accent-soft text-accent" : "border-line bg-surface text-ink-2 hover:text-ink"
                )}
              >
                {f}
              </button>
            ))}
          </div>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <span className="text-micro font-medium text-ink-3">Event:</span>
          <div className="flex flex-wrap gap-1.5">
            {eventFilters.map((f) => (
              <button
                key={f}
                type="button"
                onClick={() => {
                  setEventType(f);
                  setPage(1);
                }}
                className={cn(
                  "rounded-full border px-3 py-1.5 text-micro font-medium transition-colors duration-state ease-calm",
                  eventType === f ? "border-accent bg-accent-soft text-accent" : "border-line bg-surface text-ink-2 hover:text-ink"
                )}
              >
                {f === "all" ? "all events" : f}
              </button>
            ))}
          </div>
        </div>
      </div>

      {loading && rows.length === 0 ? (
        <p className="py-12 text-center text-micro text-ink-3">Loading earnings…</p>
      ) : (
        <>
          <DataTable columns={columns} rows={rows} rowKey={(r) => r.id} virtual />
          <div className="flex items-center justify-between pt-3">
            <p className="text-micro text-ink-3">
              Showing {rows.length} of {total} earnings
            </p>
            <div className="flex gap-2">
              <Button variant="secondary" size="sm" disabled={page <= 1} onClick={() => setPage((p) => Math.max(1, p - 1))}>
                Prev
              </Button>
              <span className="flex items-center px-2 text-micro text-ink-2">Page {page}</span>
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
