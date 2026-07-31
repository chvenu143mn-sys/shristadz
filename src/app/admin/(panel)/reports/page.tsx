"use client";

import { useMemo, useState } from "react";
import { PageHeader } from "@/components/admin/PageHeader";
import { DataTable, type Column } from "@/components/admin/DataTable";
import { StatusBadge } from "@/components/admin/StatusBadge";
import { Badge } from "@/components/ui/Badge";
import { Button } from "@/components/ui/Button";
import { reports, type MockReport } from "@/lib/mock/admin";
import { cn } from "@/utils/cn";

const filters = ["all", "open", "resolved", "dismissed"] as const;

export default function ReportsPage() {
  const [filter, setFilter] = useState<(typeof filters)[number]>("all");

  const rows = useMemo(
    () => reports.filter((r) => filter === "all" || r.status === filter),
    [filter]
  );

  const columns: Column<MockReport>[] = [
    { key: "reporter", header: "Reporter", render: (r) => <span className="font-medium">{r.reporter}</span> },
    {
      key: "target",
      header: "Reported",
      render: (r) => (
        <div>
          <p className="max-w-[220px] truncate text-ink">{r.target}</p>
          <Badge variant="muted" className="mt-1">{r.targetType}</Badge>
        </div>
      ),
    },
    { key: "reason", header: "Reason", render: (r) => <span className="text-ink-2">{r.reason}</span> },
    { key: "status", header: "Status", render: (r) => <StatusBadge status={r.status} /> },
    { key: "date", header: "Date", render: (r) => <span className="text-ink-3">{r.date}</span> },
    {
      key: "actions",
      header: "",
      render: (r) =>
        r.status === "open" ? (
          <div className="flex gap-1.5" onClick={(e) => e.stopPropagation()}>
            <Button variant="secondary" size="sm">Resolve</Button>
            <Button variant="ghost" size="sm">Dismiss</Button>
          </div>
        ) : (
          <span className="text-micro text-ink-3">—</span>
        ),
    },
  ];

  return (
    <>
      <PageHeader title="Reports" description="User-submitted reports on content and accounts" />
      <div className="flex gap-1.5 pb-4">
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
      <DataTable columns={columns} rows={rows} rowKey={(r) => r.id} />
      <p className="pt-3 text-micro text-ink-3">Showing {rows.length} of {reports.length} reports</p>
    </>
  );
}
