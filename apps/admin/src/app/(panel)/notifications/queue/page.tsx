"use client";

import { SkeletonRows } from "@/components/admin/Skeleton";
import { useCallback, useEffect, useState } from "react";
import { PageHeader } from "@/components/admin/PageHeader";
import { DataTable, type Column } from "@/components/admin/DataTable";
import { StatusBadge } from "@/components/admin/StatusBadge";
import { StatCard } from "@/components/admin/StatCard";
import { cn } from "@/utils/cn";
import { reportAdminError } from "@/lib/admin-telemetry";

type DeliveryRow = {
  id: string;
  notificationId: string;
  userId: string;
  kind: string;
  provider: string;
  state: string;
  attempts: number;
  lastError: string | null;
  providerStatus: number | null;
  providerMessageId: string | null;
  nextAttemptAt: string | null;
  acceptedAt: string | null;
  createdAt: string;
  updatedAt: string;
  finalFailureReason: string | null;
};

const STATES = ["ALL", "PENDING", "PROCESSING", "ACCEPTED", "RETRY_PENDING", "FAILED", "SUPPRESSED", "EXPIRED"] as const;
const PROVIDERS = ["ALL", "WEB_PUSH", "FCM"] as const;

function fmt(iso: string | null): string {
  if (!iso) return "—";
  return new Date(iso).toLocaleDateString("en-IN", { day: "numeric", month: "short", hour: "2-digit", minute: "2-digit" });
}

function stateBadge(state: string) {
  switch (state) {
    case "ACCEPTED": return "active";
    case "FAILED": return "revoked";
    case "SUPPRESSED": return "resolved";
    case "EXPIRED": return "revoked";
    case "RETRY_PENDING": return "pending";
    case "PROCESSING": return "pending";
    case "PENDING": return "pending";
    default: return "pending";
  }
}

export default function QueuePage() {
  const [rows, setRows] = useState<DeliveryRow[]>([]);
  const [total, setTotal] = useState(0);
  const [backlog, setBacklog] = useState(0);
  const [failed, setFailed] = useState(0);
  const [dead, setDead] = useState(0);
  const [loading, setLoading] = useState(true);
  const [state, setState] = useState<(typeof STATES)[number]>("ALL");
  const [provider, setProvider] = useState<(typeof PROVIDERS)[number]>("ALL");
  const [page, setPage] = useState(1);

  const load = useCallback(async () => {
    setLoading(true);
    try {
      const params = new URLSearchParams();
      if (state !== "ALL") params.set("state", state);
      if (provider !== "ALL") params.set("provider", provider);
      params.set("page", String(page));
      params.set("limit", "50");
      const res = await fetch(`/api/notifications/queue?${params}`, { cache: "no-store" });
      if (res.ok) {
        const data = await res.json();
        setRows(data.deliveries ?? []);
        setTotal(data.total ?? 0);
        setBacklog(data.queueBacklog ?? 0);
        setFailed(data.queueFailed ?? 0);
        setDead(data.queueDead ?? 0);
      }
    } catch (err) {
      reportAdminError(err, "notifications/queue");
    } finally {
      setLoading(false);
    }
  }, [state, provider, page]);

  useEffect(() => {
    const t = setTimeout(load, 300);
    return () => clearTimeout(t);
  }, [load]);

  const columns: Column<DeliveryRow>[] = [
    {
      key: "state",
      header: "State",
      width: 130,
      render: (r) => <StatusBadge status={stateBadge(r.state)} />,
    },
    {
      key: "provider",
      header: "Provider",
      width: 110,
      render: (r) => <span className="text-ink-2">{r.provider}</span>,
    },
    {
      key: "notification",
      header: "Notification",
      width: 180,
      render: (r) => <span className="font-mono text-micro text-ink">{r.notificationId.slice(0, 12)}</span>,
    },
    {
      key: "user",
      header: "User",
      width: 140,
      render: (r) => <span className="font-mono text-micro text-ink-2">{r.userId.slice(0, 10)}</span>,
    },
    {
      key: "attempts",
      header: "Attempts",
      width: 80,
      render: (r) => <span className="text-ink-2">{r.attempts}</span>,
    },
    {
      key: "providerStatus",
      header: "HTTP",
      width: 70,
      render: (r) => <span className="text-ink-3">{r.providerStatus ?? "—"}</span>,
    },
    {
      key: "updated",
      header: "Updated",
      width: 150,
      render: (r) => <span className="text-ink-3">{fmt(r.updatedAt)}</span>,
    },
    {
      key: "error",
      header: "Last error",
      width: 220,
      render: (r) => (
        <span className="truncate text-micro text-ink-3" title={r.lastError ?? ""}>
          {r.lastError ?? "—"}
        </span>
      ),
    },
  ];

  return (
    <>
      <PageHeader title="Delivery queue" description="Per-device delivery ledger + legacy push queue backlog" />

      <div className="grid grid-cols-2 gap-3 pb-6 lg:grid-cols-4">
        <StatCard label="Queue backlog (pending)" value={String(backlog)} />
        <StatCard label="Queue failed" value={String(failed)} />
        <StatCard label="Queue dead" value={String(dead)} />
        <StatCard label="Ledger rows (filtered)" value={String(total)} />
      </div>

      <div className="flex flex-wrap items-center gap-3 pb-4">
        <div className="flex flex-wrap gap-1.5">
          {STATES.map((s) => (
            <button
              key={s}
              type="button"
              onClick={() => {
                setState(s);
                setPage(1);
              }}
              className={cn(
                "rounded-full border px-3 py-1.5 text-micro font-medium capitalize transition-colors",
                state === s ? "border-accent bg-accent-soft text-accent" : "border-line bg-surface text-ink-2 hover:text-ink"
              )}
            >
              {s.toLowerCase()}
            </button>
          ))}
        </div>
        <div className="flex gap-1.5">
          {PROVIDERS.map((p) => (
            <button
              key={p}
              type="button"
              onClick={() => {
                setProvider(p);
                setPage(1);
              }}
              className={cn(
                "rounded-full border px-3 py-1.5 text-micro font-medium transition-colors",
                provider === p ? "border-accent bg-accent-soft text-accent" : "border-line bg-surface text-ink-2 hover:text-ink"
              )}
            >
              {p}
            </button>
          ))}
        </div>
      </div>

      {loading && rows.length === 0 ? (
        <SkeletonRows label="Loading queue…" />
      ) : (
        <>
          <DataTable columns={columns} rows={rows} rowKey={(r) => r.id} virtual empty="No deliveries match this filter" />
          <div className="flex items-center justify-between pt-3">
            <p className="text-micro text-ink-3">Showing {rows.length} of {total} ledger rows</p>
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
                disabled={rows.length < 50}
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
