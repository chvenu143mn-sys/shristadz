"use client";

import { useCallback, useEffect, useState } from "react";
import { PageHeader } from "@/components/admin/PageHeader";
import { DataTable, type Column } from "@/components/admin/DataTable";
import { StatusBadge } from "@/components/admin/StatusBadge";
import { Badge } from "@/components/ui/Badge";
import { Button } from "@/components/ui/Button";
import { cn } from "@/utils/cn";

const filters = ["all", "open", "resolved", "dismissed"] as const;

type ReportRow = {
  id: string;
  reporter: string;
  target: string;
  targetType: string;
  reason: string;
  status: string;
  date: string;
};

export default function ReportsPage() {
  const [rows, setRows] = useState<ReportRow[]>([]);
  const [total, setTotal] = useState(0);
  const [loading, setLoading] = useState(true);
  const [filter, setFilter] = useState<(typeof filters)[number]>("all");

  const load = useCallback(() => {
    fetch(`/api/reports?status=${filter}`)
      .then((res) => {
        setLoading(true);
        return res.ok ? res.json() : null;
      })
      .then((data) => {
        if (data) {
          setRows(data.reports ?? []);
          setTotal(data.total ?? 0);
        }
      })
      .catch((err) => console.error(err))
      .finally(() => setLoading(false));
  }, [filter]);

  useEffect(() => {
    load();
  }, [load]);

  const update = useCallback(
    async (id: string, status: string) => {
      try {
        await fetch("/api/reports", {
          method: "PATCH",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ id, status }),
        });
        load();
      } catch (err) {
        console.error(err);
      }
    },
    [load]
  );

  const columns: Column<ReportRow>[] = [
    { key: "reporter", header: "Reporter", width: 140, render: (r) => <span className="font-medium">{r.reporter}</span> },
    {
      key: "target",
      header: "Reported",
      width: 260,
      render: (r) => (
        <div>
          <p className="max-w-[220px] truncate text-ink">{r.target}</p>
          <Badge variant="muted" className="mt-1">{r.targetType}</Badge>
        </div>
      ),
    },
    { key: "reason", header: "Reason", width: 220, render: (r) => <span className="text-ink-2">{r.reason}</span> },
    { key: "status", header: "Status", width: 110, render: (r) => <StatusBadge status={r.status} /> },
    { key: "date", header: "Date", width: 130, render: (r) => <span className="text-ink-3">{r.date}</span> },
    {
      key: "actions",
      header: "",
      width: 170,
      render: (r) =>
        r.status === "open" ? (
          <div className="flex gap-1.5" onClick={(e) => e.stopPropagation()}>
            <Button variant="secondary" size="sm" onClick={() => update(r.id, "RESOLVED")}>Resolve</Button>
            <Button variant="ghost" size="sm" onClick={() => update(r.id, "DISMISSED")}>Dismiss</Button>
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
      {loading && rows.length === 0 ? (
        <p className="py-12 text-center text-micro text-ink-3">Loading reports…</p>
      ) : (
        <>
          <DataTable columns={columns} rows={rows} rowKey={(r) => r.id} virtual />
          <p className="pt-3 text-micro text-ink-3">Showing {rows.length} of {total} reports</p>
        </>
      )}
    </>
  );
}
