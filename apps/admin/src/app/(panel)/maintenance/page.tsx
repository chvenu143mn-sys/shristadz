"use client";

import { useEffect, useState } from "react";
import { PageHeader } from "@/components/admin/PageHeader";
import { Button } from "@/components/ui/Button";
import { Sheet } from "@/components/ui/Sheet";
import { Field, inputClass, textareaClass, Toggle } from "@/components/admin/form";
import { Plus, AlertTriangle } from "lucide-react";

export default function MaintenancePage() {
  const [enabled, setEnabled] = useState(false);
  const [message, setMessage] = useState("We are making Getnayi better. Back in a few minutes.");
  const [windows, setWindows] = useState<Array<{ id: string; window: string; reason: string }>>([]);
  const [sheetOpen, setSheetOpen] = useState(false);

  useEffect(() => {
    fetch("/api/maintenance", { cache: "no-store" })
      .then((r) => r.json())
      .then((j) => {
        setEnabled(!!j.enabled);
        if (j.message) setMessage(j.message);
        setWindows(j.windows ?? []);
      })
      .catch(() => {});
  }, []);

  async function save() {
    await fetch("/api/maintenance", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ enabled, message, windows }) });
  }

  return (
    <>
      <PageHeader title="Maintenance mode" description="Take the app offline for users" />

      <section className={enabled ? "rounded-rmd border border-amber-400/40 bg-surface p-5" : "rounded-rmd border border-line bg-surface p-5"}>
        <div className="flex flex-wrap items-center gap-4">
          <span className={enabled ? "flex h-11 w-11 items-center justify-center rounded-rsm bg-amber-400/10" : "flex h-11 w-11 items-center justify-center rounded-rsm bg-white/8"}>
            <AlertTriangle size={20} className={enabled ? "text-amber-400" : "text-ink-2"} />
          </span>
          <div className="min-w-0 flex-1">
            <p className="text-body font-semibold text-ink">
              {enabled ? "Maintenance mode is ON" : "Maintenance mode is off"}
            </p>
            <p className="text-label text-ink-2">
              {enabled ? "Users see the maintenance page. Admin panel stays accessible." : "App is live for all users."}
            </p>
          </div>
          <button
            type="button"
            role="switch"
            aria-checked={enabled}
            aria-label="Toggle maintenance mode"
            onClick={async () => {
              const next = !enabled;
              setEnabled(next);
              await fetch("/api/maintenance", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ enabled: next }) });
            }}
            className={enabled ? "relative h-6 w-11 rounded-full bg-amber-400 transition-colors duration-state ease-calm" : "relative h-6 w-11 rounded-full bg-white/12 transition-colors duration-state ease-calm"}
          >
            <span className={enabled ? "absolute left-0.5 top-0.5 h-5 w-5 rounded-full bg-white transition-transform duration-state ease-calm translate-x-5" : "absolute left-0.5 top-0.5 h-5 w-5 rounded-full bg-white transition-transform duration-state ease-calm"} />
          </button>
        </div>
        <div className="pt-5">
          <Field label="Maintenance message" hint="Real AppSetting maintenance_message">
            <textarea rows={3} value={message} onChange={(e) => setMessage(e.target.value)} className={textareaClass} />
          </Field>
          <div className="pt-4">
            <Button size="sm" variant="secondary" onClick={save}>Save message</Button>
          </div>
        </div>
      </section>

      <section className="mt-4">
        <div className="flex items-center justify-between pb-3">
          <h2 className="text-body font-semibold text-ink">Scheduled windows</h2>
          <Button size="sm" variant="secondary" onClick={() => setSheetOpen(true)}>
            <Plus size={15} /> Schedule
          </Button>
        </div>
        <div className="flex flex-col gap-3">
          {windows.map((w) => (
            <div key={w.id} className="flex flex-wrap items-center gap-3 rounded-rmd border border-line bg-surface p-4">
              <div className="min-w-0 flex-1">
                <p className="font-medium text-ink">{w.window}</p>
                <p className="text-micro text-ink-2">{w.reason}</p>
              </div>
              <Button variant="ghost" size="sm" className="text-like hover:text-like">Cancel</Button>
            </div>
          ))}
        </div>
      </section>

      <Sheet open={sheetOpen} onOpenChange={() => setSheetOpen(false)}>
        <div className="flex flex-col gap-4 px-5 pb-8">
          <h2 className="text-body font-semibold text-ink">Schedule maintenance</h2>
          <Field label="Start">
            <input type="datetime-local" className={inputClass} />
          </Field>
          <Field label="End">
            <input type="datetime-local" className={inputClass} />
          </Field>
          <Field label="Reason">
            <input type="text" placeholder="e.g. Database migration" className={inputClass} />
          </Field>
          <Button fullWidth onClick={() => setSheetOpen(false)}>Schedule window</Button>
        </div>
      </Sheet>
    </>
  );
}
