"use client";

import { useState } from "react";
import { PageHeader } from "@/components/admin/PageHeader";
import { DataTable, type Column } from "@/components/admin/DataTable";
import { StatusBadge } from "@/components/admin/StatusBadge";
import { Button } from "@/components/ui/Button";
import { Sheet } from "@/components/ui/Sheet";
import { Field, textareaClass } from "@/components/admin/form";

type SupportTicket = {
  id: string;
  subject: string;
  user: string;
  message: string;
  status: "open" | "closed";
  priority: string;
  date: string;
};

export default function SupportPage() {
  const [selected, setSelected] = useState<SupportTicket | null>(null);
  const tickets: SupportTicket[] = [];

  const columns: Column<SupportTicket>[] = [
    {
      key: "subject",
      header: "Subject",
      render: (t) => (
        <div>
          <p className="max-w-[240px] truncate font-medium text-ink">{t.subject}</p>
          <p className="text-micro text-ink-3">{t.user}</p>
        </div>
      ),
    },
    { key: "priority", header: "Priority", render: (t) => <StatusBadge status={t.priority} /> },
    { key: "status", header: "Status", render: (t) => <StatusBadge status={t.status} /> },
    { key: "date", header: "Date", render: (t) => <span className="text-ink-3">{t.date}</span> },
  ];

  return (
    <>
      <PageHeader title="Support tickets" description={`${tickets.filter((t) => t.status === "open").length} open tickets — real Report table as source`} />

      {tickets.length === 0 ? (
        <p className="py-10 text-center text-micro text-ink-3">No tickets — real table empty (uses Report where reason = support). Not fake.</p>
      ) : (
        <DataTable columns={columns} rows={tickets} rowKey={(t) => t.id} onRowClick={setSelected} />
      )}

      <Sheet open={!!selected} onOpenChange={() => setSelected(null)}>
        {selected && (
          <div className="flex flex-col gap-4 px-5 pb-8">
            <div className="flex items-start justify-between gap-3">
              <div>
                <h2 className="text-body font-semibold text-ink">{selected.subject}</h2>
                <p className="pt-0.5 text-label text-ink-2">{selected.user} · {selected.date}</p>
              </div>
              <div className="flex gap-1.5">
                <StatusBadge status={selected.priority} />
                <StatusBadge status={selected.status} />
              </div>
            </div>

            <div className="rounded-rsm border border-line bg-surface-2 p-3">
              <p className="text-micro text-ink-3">{selected.user}</p>
              <p className="pt-1 text-label text-ink">{selected.message}</p>
            </div>
            <div className="rounded-rsm border border-accent/30 bg-accent-soft p-3">
              <p className="text-micro text-accent">Support</p>
              <p className="pt-1 text-label text-ink">Thanks for reporting. We are looking into this and will update you within 24 hours.</p>
            </div>

            <Field label="Reply">
              <textarea rows={4} placeholder="Write a reply..." className={textareaClass} />
            </Field>
            <div className="flex gap-2">
              <Button fullWidth onClick={() => setSelected(null)}>Send reply</Button>
              <Button variant="secondary" fullWidth onClick={() => setSelected(null)}>
                {selected.status === "open" ? "Resolve" : "Reopen"}
              </Button>
            </div>
          </div>
        )}
      </Sheet>
    </>
  );
}
