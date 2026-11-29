"use client";

import { SkeletonCards } from "@/components/admin/Skeleton";
import { useCallback, useEffect, useState } from "react";
import { PageHeader } from "@/components/admin/PageHeader";
import { DataTable, type Column } from "@/components/admin/DataTable";
import { StatusBadge } from "@/components/admin/StatusBadge";
import { Badge } from "@/lib/ui/Badge";
import { StatCard } from "@/components/admin/StatCard";
import { Search } from "lucide-react";
import { cn } from "@/utils/cn";
import { reportAdminError } from "@/lib/admin-telemetry";

const filters = ["all", "healthy", "expired", "revoked", "active"] as const;

type PushRow = {
  id: string;
  userId: string;
  user: { id: string; name: string | null; username: string; email: string | null; image: string | null } | null;
  userLabel: string;
  handle: string;
  endpoint: string;
  endpointShort: string;
  deviceName: string | null;
  userAgent: string | null;
  health: "revoked" | "expired" | "healthy";
  status: string;
  isRevoked: boolean;
  isExpired: boolean;
  lastSeen: string;
  createdAtLabel: string;
  pushPreference: boolean | null;
};

type HealthStats = { total: number; active: number; revoked: number; expired: number; healthy: number };

export default function PushHealthPage() {
  const [rows, setRows] = useState<PushRow[]>([]);
  const [total, setTotal] = useState(0);
  const [health, setHealth] = useState<HealthStats | null>(null);
  const [loading, setLoading] = useState(true);
  const [q, setQ] = useState("");
  const [filter, setFilter] = useState<(typeof filters)[number]>("all");
  const [page, setPage] = useState(1);

  const load = useCallback(async () => {
    setLoading(true);
    try {
      const params = new URLSearchParams();
      if (q.trim()) params.set("q", q.trim());
      if (filter !== "all") params.set("status", filter);
      params.set("page", String(page));
      params.set("limit", "50");
      const res = await fetch(`/api/push-health?${params}`, { cache: "no-store" });
      if (res.ok) {
        const data = await res.json();
        setRows(data.subscriptions ?? []);
        setTotal(data.total ?? 0);
        setHealth(data.health ?? null);
      }
    } catch (err) {
      reportAdminError(err, "push-health");
    } finally {
      setLoading(false);
    }
  }, [q, filter, page]);

  useEffect(() => {
    const t = setTimeout(load, 250);
    return () => clearTimeout(t);
  }, [load]);

  const columns: Column<PushRow>[] = [
    {
      key: "endpoint",
      header: "Endpoint",
      width: 280,
      render: (r) => (
        <span className="max-w-[260px] truncate font-mono text-micro text-ink" title={r.endpoint}>
          {r.endpointShort}
        </span>
      ),
    },
    {
      key: "user",
      header: "User",
      width: 180,
      render: (r) => (
        <div className="min-w-0">
          <p className="truncate text-label font-medium text-ink">{r.userLabel}</p>
          <p className="truncate text-micro text-ink-3">{r.handle}</p>
        </div>
      ),
    },
    {
      key: "device",
      header: "Device",
      width: 160,
      render: (r) => (
        <span className="truncate text-ink-2" title={r.userAgent ?? ""}>
          {r.deviceName ?? (r.userAgent ? r.userAgent.slice(0, 32) : " - ")}
        </span>
      ),
    },
    {
      key: "health",
      header: "Health",
      width: 110,
      render: (r) => {
        const tone = r.health === "healthy" ? "active" : r.health === "expired" ? "pending" : "suspended";
        return <StatusBadge status={tone === "suspended" ? "revoked" : tone === "pending" ? "expired" : "active"} />;
      },
    },
    {
      key: "lastSeen",
      header: "Last seen",
      width: 160,
      render: (r) => <span className="text-ink-3">{r.lastSeen}</span>,
    },
    {
      key: "pref",
      header: "Pref",
      width: 80,
      render: (r) => (r.pushPreference === false ? <Badge variant="muted">off</Badge> : <span className="text-ink-3"> - </span>),
    },
  ];

  return (
    <>
      <PageHeader title="Push health" description="push_subscriptions (endpoint, revoked_at) + user_notification_preferences  -  healthy vs revoked vs expired" />

      <div className="grid grid-cols-2 gap-3 pb-6 lg:grid-cols-4">
        <StatCard label="Total subscriptions" value={health ? String(health.total) : " - "} />
        <StatCard label="Healthy (active)" value={health ? String(health.healthy) : " - "} />
        <StatCard label="Revoked" value={health ? String(health.revoked) : " - "} />
        <StatCard label="Expired (>30d)" value={health ? String(health.expired) : " - "} />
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
            placeholder="Search endpoint, user"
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
        <SkeletonCards label="Loading push health…" />
      ) : (
        <>
          <DataTable columns={columns} rows={rows} rowKey={(r) => r.id} virtual empty="No push subscriptions yet" />
          <div className="flex items-center justify-between pt-3">
            <p className="text-micro text-ink-3">
              Showing {rows.length} of {total} subscriptions · expired = last_seen_at &gt;30d &amp; revoked_at is null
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
