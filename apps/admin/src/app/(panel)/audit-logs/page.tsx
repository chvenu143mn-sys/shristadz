"use client";

import { SkeletonRows } from "@/components/admin/Skeleton";
import { useCallback, useEffect, useState } from "react";
import { PageHeader } from "@/components/admin/PageHeader";
import { DataTable, type Column } from "@/components/admin/DataTable";
import { Button } from "@/lib/ui/Button";
import { cn } from "@/utils/cn";
import { reportAdminError } from "@/lib/admin-telemetry";

type AuditLogRow = {
  id: string;
  time: string;
  admin: string | null;
  action: string;
  target: string;
  details: unknown;
  ip: string | null;
};

const actionFilters = ["all", "user", "video", "category", "promotion", "legal", "gate"] as const;

function summarize(details: unknown): string {
  if (details == null) return " - ";
  const json = JSON.stringify(details);
  return json.length > 140 ? `${json.slice(0, 137)}…` : json;
}

export default function AuditLogsPage() {
  const [logs, setLogs] = useState<AuditLogRow[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [filter, setFilter] = useState<(typeof actionFilters)[number]>("all");
  const [page, setPage] = useState(1);
  const [total, setTotal] = useState(0);
  const [totalPages, setTotalPages] = useState(1);

  const load = useCallback(() => {
    const params = new URLSearchParams({ page: String(page), limit: "50" });
    if (filter !== "all") params.set("action", filter);
    fetch(`/api/audit-logs?${params.toString()}`)
      .then((res) => {
        setLoading(true);
        return res.json();
      })
      .then((data) => {
        if (data?.error) {
          setError(data.error);
          return;
        }
        setLogs(data.entries ?? []);
        setTotal(data.total ?? 0);
        setTotalPages(Math.max(1, Math.ceil((data.total ?? 0) / 50)));
      })
      .catch((err) => {
        reportAdminError(err, "audit-logs");
        setError("Failed to load audit logs");
      })
      .finally(() => setLoading(false));
  }, [filter, page]);

  useEffect(() => {
    load();
  }, [load]);

  const setFilterAndReset = useCallback((f: (typeof actionFilters)[number]) => {
    setFilter(f);
    setPage(1);
  }, []);

  const columns: Column<AuditLogRow>[] = [
    {
      key: "time",
      header: "Timestamp",
      width: 170,
      sortValue: (l) => l.time,
      render: (l) => (
        <span className="whitespace-nowrap text-ink-3">
          {new Date(l.time).toLocaleString("en-IN", { day: "numeric", month: "short", hour: "2-digit", minute: "2-digit" })}
        </span>
      ),
    },
    {
      key: "admin",
      header: "Admin",
      width: 140,
      sortValue: (l) => l.admin ?? null,
      render: (l) => <span className="font-medium">{l.admin ?? " - "}</span>,
    },
    {
      key: "action",
      header: "Action",
      width: 180,
      sortValue: (l) => l.action,
      render: (l) => <code className="rounded bg-white/8 px-1.5 py-0.5 font-mono text-micro text-ink">{l.action}</code>,
    },
    {
      key: "target",
      header: "Target",
      width: 200,
      sortValue: (l) => l.target,
      render: (l) => <span className="text-ink-2">{l.target}</span>,
    },
    {
      key: "details",
      header: "Details",
      render: (l) => <code className="block truncate font-mono text-micro text-ink-3" title={summarize(l.details)}>{summarize(l.details)}</code>,
    },
    { key: "ip", header: "IP", width: 130, render: (l) => <span className="font-mono text-micro text-ink-3">{l.ip ?? " - "}</span> },
  ];

  return (
    <>
      <PageHeader title="Audit logs" description="Every admin action, recorded" />
      <div className="flex flex-wrap gap-1.5 pb-4">
        {actionFilters.map((f) => (
          <button
            key={f}
            type="button"
            onClick={() => setFilterAndReset(f)}
            className={cn(
              "rounded-full border px-3 py-1.5 text-micro font-medium capitalize transition-colors duration-state ease-calm",
              filter === f ? "border-accent bg-accent-soft text-accent" : "border-line bg-surface text-ink-2 hover:text-ink"
            )}
          >
            {f === "all" ? "All" : f}
          </button>
        ))}
      </div>
      {error ? (
        <p className="py-12 text-center text-micro text-error">{error}</p>
      ) : loading && logs.length === 0 ? (
        <SkeletonRows label="Loading audit logs…" />
      ) : (
        <>
          <DataTable columns={columns} rows={logs} rowKey={(l) => l.id} virtual empty={filter === "all" ? "No audit entries yet" : `No ${filter} actions`} />
          <div className="flex flex-wrap items-center justify-between gap-3 pt-3">
            <p className="text-micro text-ink-3">
              Showing {logs.length} of {total} entries {totalPages > 1 ? `· page ${page} of ${totalPages}` : ""}
            </p>
            {totalPages > 1 && (
              <div className="flex gap-1.5">
                <Button variant="secondary" size="sm" disabled={page <= 1 || loading} onClick={() => setPage((p) => Math.max(1, p - 1))}>
                  Previous
                </Button>
                <Button variant="secondary" size="sm" disabled={page >= totalPages || loading} onClick={() => setPage((p) => Math.min(totalPages, p + 1))}>
                  Next
                </Button>
              </div>
            )}
          </div>
        </>
      )}
    </>
  );
}
