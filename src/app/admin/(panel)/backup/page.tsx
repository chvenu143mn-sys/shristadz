"use client";

import { useState } from "react";
import { PageHeader } from "@/components/admin/PageHeader";
import { Button } from "@/components/ui/Button";
import { Field, selectClass } from "@/components/admin/form";
import { DataTable, type Column } from "@/components/admin/DataTable";
import { DatabaseBackup, CheckCircle2 } from "lucide-react";

type BackupRow = { id: string; date: string; size: string; type: string; status: string };

const history: BackupRow[] = [
  { id: "bk1", date: "26 Jul 2026, 02:00", size: "4.2 GB", type: "Scheduled", status: "completed" },
  { id: "bk2", date: "25 Jul 2026, 02:00", size: "4.1 GB", type: "Scheduled", status: "completed" },
  { id: "bk3", date: "24 Jul 2026, 14:22", size: "4.1 GB", type: "Manual", status: "completed" },
  { id: "bk4", date: "24 Jul 2026, 02:00", size: "4.0 GB", type: "Scheduled", status: "completed" },
  { id: "bk5", date: "23 Jul 2026, 02:00", size: "3.9 GB", type: "Scheduled", status: "failed" },
  { id: "bk6", date: "22 Jul 2026, 02:00", size: "3.9 GB", type: "Scheduled", status: "completed" },
];

export default function BackupPage() {
  const [running, setRunning] = useState(false);

  const columns: Column<BackupRow>[] = [
    { key: "date", header: "Date", render: (b) => <span className="whitespace-nowrap text-ink-3">{b.date}</span> },
    { key: "size", header: "Size", render: (b) => <span className="font-medium">{b.size}</span> },
    { key: "type", header: "Type", render: (b) => <span className="text-ink-2">{b.type}</span> },
    {
      key: "status",
      header: "Status",
      render: (b) => (
        <span className={b.status === "completed" ? "text-emerald-400" : "text-like"}>{b.status}</span>
      ),
    },
    {
      key: "actions",
      header: "",
      render: () => (
        <Button variant="ghost" size="sm" onClick={(e) => e.stopPropagation()}>Restore</Button>
      ),
    },
  ];

  return (
    <>
      <PageHeader title="Backup" description="Database backups and recovery" />

      <section className="rounded-rmd border border-line bg-surface p-5">
        <div className="flex flex-wrap items-center gap-4">
          <span className="flex h-11 w-11 items-center justify-center rounded-rsm bg-emerald-400/10">
            <CheckCircle2 size={20} className="text-emerald-400" />
          </span>
          <div className="min-w-0 flex-1">
            <p className="text-body font-semibold text-ink">Last backup: 26 Jul 2026, 02:00</p>
            <p className="text-label text-ink-2">4.2 GB · Completed in 3m 41s · Stored in ap-south-1</p>
          </div>
          <Button onClick={() => setRunning(true)} disabled={running}>
            <DatabaseBackup size={15} /> {running ? "Backing up..." : "Back up now"}
          </Button>
        </div>
      </section>

      <section className="mt-4 rounded-rmd border border-line bg-surface p-5">
        <Field label="Backup schedule">
          <select className={selectClass} defaultValue="Daily at 02:00 IST">
            <option>Every 6 hours</option>
            <option>Daily at 02:00 IST</option>
            <option>Weekly on Sunday</option>
          </select>
        </Field>
        <div className="pt-4">
          <Button size="sm" variant="secondary">Save schedule</Button>
        </div>
      </section>

      <section className="mt-4">
        <h2 className="pb-3 text-body font-semibold text-ink">Backup history</h2>
        <DataTable columns={columns} rows={history} rowKey={(b) => b.id} />
      </section>
    </>
  );
}
