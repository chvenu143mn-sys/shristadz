"use client";

import { SkeletonRows } from "@/components/admin/Skeleton";
import { useCallback, useEffect, useState } from "react";
import { PageHeader } from "@/components/admin/PageHeader";
import { DataTable, type Column } from "@/components/admin/DataTable";
import { StatusBadge } from "@/components/admin/StatusBadge";
import { StatCard } from "@/components/admin/StatCard";
import { Search } from "lucide-react";
import { cn } from "@/utils/cn";
import { reportAdminError } from "@/lib/admin-telemetry";

type DeviceRow = {
  id: string;
  userId: string;
  userLabel: string;
  handle: string | null;
  platform: string;
  provider: string;
  tokenHashShort: string | null;
  installationId: string | null;
  appVersion: string | null;
  osVersion: string | null;
  deviceName: string | null;
  locale: string | null;
  timeZone: string | null;
  permissionState: string;
  status: string;
  lastTokenRefresh: string | null;
  lastSeen: string | null;
  lastProviderError: string | null;
  createdAt: string;
  revokedAt: string | null;
};

const PLATFORM_FILTERS = ["all", "ANDROID", "IOS"] as const;
const STATUS_FILTERS = ["all", "active", "inactive", "revoked"] as const;

function fmt(iso: string | null): string {
  if (!iso) return "—";
  return new Date(iso).toLocaleDateString("en-IN", { day: "numeric", month: "short", hour: "2-digit", minute: "2-digit" });
}

export default function DevicesPage() {
  const [rows, setRows] = useState<DeviceRow[]>([]);
  const [total, setTotal] = useState(0);
  const [loading, setLoading] = useState(true);
  const [q, setQ] = useState("");
  const [platform, setPlatform] = useState<(typeof PLATFORM_FILTERS)[number]>("all");
  const [status, setStatus] = useState<(typeof STATUS_FILTERS)[number]>("all");
  const [page, setPage] = useState(1);

  const load = useCallback(async () => {
    setLoading(true);
    try {
      const params = new URLSearchParams();
      if (q.trim()) params.set("q", q.trim());
      if (platform !== "all") params.set("platform", platform);
      if (status !== "all") params.set("status", status);
      params.set("page", String(page));
      params.set("limit", "50");
      const res = await fetch(`/api/notifications/devices?${params}`, { cache: "no-store" });
      if (res.ok) {
        const data = await res.json();
        setRows(data.devices ?? []);
        setTotal(data.total ?? 0);
      }
    } catch (err) {
      reportAdminError(err, "notifications/devices");
    } finally {
      setLoading(false);
    }
  }, [q, platform, status, page]);

  useEffect(() => {
    const t = setTimeout(load, 250);
    return () => clearTimeout(t);
  }, [load]);

  const columns: Column<DeviceRow>[] = [
    {
      key: "device",
      header: "Device",
      width: 200,
      render: (r) => (
        <div className="min-w-0">
          <p className="truncate text-label font-medium text-ink">{r.deviceName ?? "Native device"}</p>
          <p className="truncate text-micro text-ink-3">{r.osVersion ?? r.platform}</p>
        </div>
      ),
    },
    {
      key: "user",
      header: "User",
      width: 180,
      render: (r) => (
        <div className="min-w-0">
          <p className="truncate text-label font-medium text-ink">{r.userLabel}</p>
          {r.handle && <p className="truncate text-micro text-ink-3">{r.handle}</p>}
        </div>
      ),
    },
    {
      key: "platform",
      header: "Platform",
      width: 100,
      render: (r) => <span className="text-ink-2">{r.platform}</span>,
    },
    {
      key: "permission",
      header: "Permission",
      width: 110,
      render: (r) => (
        <StatusBadge
          status={r.permissionState === "granted" ? "active" : r.permissionState === "denied" ? "suspended" : "pending"}
        />
      ),
    },
    {
      key: "status",
      header: "Status",
      width: 100,
      render: (r) => (
        <StatusBadge status={r.status === "active" ? "active" : r.status === "revoked" ? "revoked" : "pending"} />
      ),
    },
    {
      key: "token",
      header: "Token (hash)",
      width: 140,
      render: (r) => <span className="font-mono text-micro text-ink-3">{r.tokenHashShort ?? "—"}</span>,
    },
    {
      key: "lastSeen",
      header: "Last seen",
      width: 150,
      render: (r) => <span className="text-ink-3">{fmt(r.lastSeen)}</span>,
    },
    {
      key: "lastError",
      header: "Last provider error",
      width: 180,
      render: (r) => (
        <span className="truncate text-micro text-ink-3" title={r.lastProviderError ?? ""}>
          {r.lastProviderError ?? "—"}
        </span>
      ),
    },
  ];

  return (
    <>
      <PageHeader title="Native devices" description="FCM device registrations (Android + iOS) — tokens are hashed, never shown raw" />

      <div className="grid grid-cols-2 gap-3 pb-6 lg:grid-cols-4">
        <StatCard label="Total registrations" value={String(total)} />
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
            placeholder="Search user, device, OS, token hash"
            className="h-9 w-full rounded-rsm border border-line bg-surface pl-9 pr-3 text-label text-ink placeholder:text-ink-3 focus:border-accent focus:outline-none"
          />
        </div>
        <div className="flex gap-1.5">
          {PLATFORM_FILTERS.map((f) => (
            <button
              key={f}
              type="button"
              onClick={() => {
                setPlatform(f);
                setPage(1);
              }}
              className={cn(
                "rounded-full border px-3 py-1.5 text-micro font-medium capitalize transition-colors",
                platform === f ? "border-accent bg-accent-soft text-accent" : "border-line bg-surface text-ink-2 hover:text-ink"
              )}
            >
              {f.toLowerCase()}
            </button>
          ))}
        </div>
        <div className="flex gap-1.5">
          {STATUS_FILTERS.map((f) => (
            <button
              key={f}
              type="button"
              onClick={() => {
                setStatus(f);
                setPage(1);
              }}
              className={cn(
                "rounded-full border px-3 py-1.5 text-micro font-medium capitalize transition-colors",
                status === f ? "border-accent bg-accent-soft text-accent" : "border-line bg-surface text-ink-2 hover:text-ink"
              )}
            >
              {f}
            </button>
          ))}
        </div>
      </div>

      {loading && rows.length === 0 ? (
        <SkeletonRows label="Loading devices…" />
      ) : (
        <>
          <DataTable columns={columns} rows={rows} rowKey={(r) => r.id} virtual empty="No native devices registered yet" />
          <div className="flex items-center justify-between pt-3">
            <p className="text-micro text-ink-3">Showing {rows.length} of {total} registrations</p>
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
