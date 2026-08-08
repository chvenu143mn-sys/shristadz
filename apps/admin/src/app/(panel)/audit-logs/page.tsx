"use client";

import { useMemo, useState } from "react";
import { PageHeader } from "@/components/admin/PageHeader";
import { DataTable, type Column } from "@/components/admin/DataTable";
import { cn } from "@/utils/cn";

type AuditLogRow = {
  id: string;
  time: string;
  admin: string;
  action: string;
  target: string;
  details: string;
  ip: string;
};

const auditLogs: AuditLogRow[] = [];

const actionFilters = ["all", "user", "video", "report", "settings"] as const;

export default function AuditLogsPage() {
  const [filter, setFilter] = useState<(typeof actionFilters)[number]>("all");

  const rows = useMemo(
    () => auditLogs.filter((l) => filter === "all" || l.action.startsWith(filter)),
    [filter]
  );

  const columns: Column<AuditLogRow>[] = [
    { key: "time", header: "Timestamp", width: 170, render: (l) => <span className="whitespace-nowrap text-ink-3">{l.time}</span> },
    { key: "admin", header: "Admin", width: 140, render: (l) => <span className="font-medium">{l.admin}</span> },
    {
      key: "action",
      header: "Action",
      width: 180,
      render: (l) => <code className="rounded bg-white/8 px-1.5 py-0.5 font-mono text-micro text-ink">{l.action}</code>,
    },
    { key: "target", header: "Target", width: 200, render: (l) => <span className="text-ink-2">{l.target}</span> },
    { key: "ip", header: "IP", width: 140, render: (l) => <span className="font-mono text-micro text-ink-3">{l.ip}</span> },
  ];

  return (
    <>
      <PageHeader title="Audit logs" description="Every admin action, recorded" />
      <div className="flex gap-1.5 pb-4">
        {actionFilters.map((f) => (
          <button
            key={f}
            type="button"
            onClick={() => setFilter(f)}
            className={cn(
              "rounded-full border px-3 py-1.5 text-micro font-medium capitalize transition-colors duration-state ease-calm",
              filter === f ? "border-accent bg-accent-soft text-accent" : "border-line bg-surface text-ink-2 hover:text-ink"
            )}
          >
            {f === "all" ? "All" : f}
          </button>
        ))}
      </div>
      <DataTable columns={columns} rows={rows} rowKey={(l) => l.id} virtual />
      <p className="pt-3 text-micro text-ink-3">Showing {rows.length} of {auditLogs.length} entries</p>
    </>
  );
}
