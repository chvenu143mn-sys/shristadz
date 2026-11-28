"use client";

import { useEffect, useRef, useState } from "react";
import { PageHeader } from "@/components/admin/PageHeader";
import { Button } from "@/lib/ui/Button";
import { Sheet } from "@/lib/ui/Sheet";
import { Field, inputClass, textareaClass } from "@/components/admin/form";
import { Plus, AlertTriangle } from "lucide-react";

export default function MaintenancePage() {
  const [enabled, setEnabled] = useState(false);
  const [message, setMessage] = useState("We are making Getnayi better. Back in a few minutes.");
  const [windows, setWindows] = useState<Array<{ id: string; window: string; reason: string }>>([]);
  const [sheetOpen, setSheetOpen] = useState(false);
  const [start, setStart] = useState("");
  const [end, setEnd] = useState("");
  const [reason, setReason] = useState("");
  const [saving, setSaving] = useState(false);
  const [cancelBusy, setCancelBusy] = useState<string | null>(null);
  const [sheetError, setSheetError] = useState("");
  const [actionError, setActionError] = useState("");
  const [toggleBusy, setToggleBusy] = useState(false);
  const toggleBusyRef = useRef(false);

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
    setActionError("");
    try {
      const res = await fetch("/api/maintenance", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ enabled, message, windows }),
      });
      if (!res.ok) {
        const j = await res.json().catch(() => ({}));
        setActionError(j.error ?? "Failed to save maintenance settings.");
      }
    } catch {
      setActionError("Failed to save maintenance settings. Check your connection.");
    }
  }

  async function scheduleWindow() {
    if (!start || !end) {
      setSheetError("Set both start and end times.");
      return;
    }
    if (new Date(end).getTime() <= new Date(start).getTime()) {
      setSheetError("End must be after start.");
      return;
    }
    const next = [
      ...windows,
      {
        id: crypto.randomUUID(),
        window: `${start} → ${end}`,
        reason: reason.trim() || "Scheduled maintenance",
      },
    ];
    setSaving(true);
    setSheetError("");
    try {
      const res = await fetch("/api/maintenance", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ windows: next }),
      });
      if (!res.ok) {
        const j = await res.json().catch(() => ({}));
        setSheetError(j.error ?? "Failed to schedule the window.");
        return;
      }
      setWindows(next);
      setSheetOpen(false);
      setStart("");
      setEnd("");
      setReason("");
    } finally {
      setSaving(false);
    }
  }

  async function cancelWindow(id: string) {
    const next = windows.filter((w) => w.id !== id);
    setCancelBusy(id);
    setSheetError("");
    try {
      const res = await fetch("/api/maintenance", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ windows: next }),
      });
      if (!res.ok) {
        const j = await res.json().catch(() => ({}));
        setSheetError(j.error ?? "Failed to cancel the window.");
        return;
      }
      setWindows(next);
    } finally {
      setCancelBusy(null);
    }
  }

  return (
    <>
      <PageHeader title="Maintenance mode" description="Take the app offline for users" />

      {actionError && (
        <p role="alert" className="mb-3 rounded-rsm border border-like/20 bg-like/10 px-3 py-2 text-micro text-error">
          {actionError}
        </p>
      )}

      <section className={enabled ? "rounded-rmd border border-warning/40 bg-surface p-5" : "rounded-rmd border border-line bg-surface p-5"}>
        <div className="flex flex-wrap items-center gap-4">
          <span className={enabled ? "flex h-11 w-11 items-center justify-center rounded-rsm bg-warning/10" : "flex h-11 w-11 items-center justify-center rounded-rsm bg-white/8"}>
            <AlertTriangle size={20} className={enabled ? "text-warning" : "text-ink-2"} />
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
            disabled={toggleBusy}
            onClick={async () => {
              if (toggleBusyRef.current) return;
              toggleBusyRef.current = true;
              setToggleBusy(true);
              const next = !enabled;
              setEnabled(next);
              setActionError("");
              try {
                const res = await fetch("/api/maintenance", {
                  method: "POST",
                  headers: { "Content-Type": "application/json" },
                  body: JSON.stringify({ enabled: next }),
                });
                if (!res.ok) {
                  const j = await res.json().catch(() => ({}));
                  setActionError(j.error ?? "Failed to update maintenance mode.");
                  setEnabled(!next);
                }
              } catch {
                setActionError("Failed to update maintenance mode. Check your connection.");
                setEnabled(!next);
              } finally {
                toggleBusyRef.current = false;
                setToggleBusy(false);
              }
            }}
            className={enabled ? "relative h-6 w-11 rounded-full bg-warning transition-colors duration-state ease-calm" : "relative h-6 w-11 rounded-full bg-white/12 transition-colors duration-state ease-calm"}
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
          <Button size="sm" variant="secondary" onClick={() => { setSheetError(""); setSheetOpen(true); }}>
            <Plus size={15} /> Schedule
          </Button>
        </div>
        <div className="flex flex-col gap-3">
          {windows.length === 0 ? (
            <p className="rounded-rmd border border-line bg-surface p-4 text-micro text-ink-3">No scheduled windows</p>
          ) : (
            windows.map((w) => (
              <div key={w.id} className="flex flex-wrap items-center gap-3 rounded-rmd border border-line bg-surface p-4">
                <div className="min-w-0 flex-1">
                  <p className="font-medium text-ink">{w.window}</p>
                  <p className="text-micro text-ink-2">{w.reason}</p>
                </div>
                <Button variant="ghost" size="sm" className="text-error hover:text-error" disabled={cancelBusy === w.id} onClick={() => cancelWindow(w.id)}>
                  {cancelBusy === w.id ? "Cancelling…" : "Cancel"}
                </Button>
              </div>
            ))
          )}
        </div>
      </section>

      <Sheet open={sheetOpen} onOpenChange={() => setSheetOpen(false)}>
        <div className="flex flex-col gap-4 px-5 pb-8">
          <h2 className="text-body font-semibold text-ink">Schedule maintenance</h2>
          <Field label="Start">
            <input type="datetime-local" className={inputClass} value={start} onChange={(e) => setStart(e.target.value)} />
          </Field>
          <Field label="End">
            <input type="datetime-local" className={inputClass} value={end} onChange={(e) => setEnd(e.target.value)} />
          </Field>
          <Field label="Reason">
            <input type="text" placeholder="e.g. Database migration" className={inputClass} value={reason} onChange={(e) => setReason(e.target.value)} />
          </Field>
          {sheetError && <p role="alert" className="text-micro font-medium text-error">{sheetError}</p>}
          <Button fullWidth onClick={scheduleWindow} disabled={saving}>
            {saving ? "Scheduling…" : "Schedule window"}
          </Button>
        </div>
      </Sheet>
    </>
  );
}
