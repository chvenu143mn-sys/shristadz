"use client";

import { SkeletonRows } from "@/components/admin/Skeleton";
import { useCallback, useEffect, useState } from "react";
import { PageHeader } from "@/components/admin/PageHeader";
import { Button } from "@/lib/ui/Button";
import { StatusBadge } from "@/components/admin/StatusBadge";
import { Field, inputClass, textareaClass, selectClass } from "@/components/admin/form";
import { Sheet } from "@/lib/ui/Sheet";
import { reportAdminError } from "@/lib/admin-telemetry";

type Incident = {
  id: string;
  title: string;
  severity: string;
  status: string;
  affectedServices: string[];
  summary: string | null;
  ownerId: string | null;
  createdAt: string;
  resolvedAt: string | null;
};

const STATUS_FILTERS = ["all", "open", "in_progress", "resolved", "closed"] as const;

export default function IncidentsPage() {
  const [rows, setRows] = useState<Incident[]>([]);
  const [total, setTotal] = useState(0);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [filter, setFilter] = useState<(typeof STATUS_FILTERS)[number]>("all");
  const [createOpen, setCreateOpen] = useState(false);
  const [busy, setBusy] = useState(false);
  const [formError, setFormError] = useState("");
  const [title, setTitle] = useState("");
  const [severity, setSeverity] = useState("medium");
  const [services, setServices] = useState("");
  const [summary, setSummary] = useState("");

  const load = useCallback(async () => {
    setLoading(true);
    setError("");
    try {
      const params = new URLSearchParams();
      params.set("status", filter);
      const res = await fetch(`/api/ops/incidents?${params}`, { cache: "no-store" });
      if (res.ok) {
        const data = await res.json();
        setRows(data.incidents ?? []);
        setTotal(data.total ?? 0);
      } else {
        setError("Could not load incidents.");
      }
    } catch (err) {
      reportAdminError(err, "ops/incidents");
      setError("Could not load incidents. Check your connection and try again.");
    } finally {
      setLoading(false);
    }
  }, [filter]);

  useEffect(() => {
    const t = setTimeout(() => void load(), 250);
    return () => clearTimeout(t);
  }, [load]);

  const transition = async (incident: Incident, status: string) => {
    setError("");
    try {
      const res = await fetch("/api/ops/incidents", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ id: incident.id, status }),
      });
      if (!res.ok) {
        const j = await res.json().catch(() => ({}));
        setError(j.error ?? "Action failed.");
        return;
      }
      await load();
    } catch {
      setError("Action failed. Check your connection and try again.");
    }
  };

  const create = async () => {
    setFormError("");
    if (!title.trim()) {
      setFormError("Title is required.");
      return;
    }
    setBusy(true);
    try {
      const res = await fetch("/api/ops/incidents", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          title: title.trim(),
          severity,
          affectedServices: services.split(",").map((s) => s.trim()).filter(Boolean),
          summary: summary.trim() || null,
        }),
      });
      if (!res.ok) {
        const j = await res.json().catch(() => ({}));
        setFormError(j.error ?? "Could not create incident.");
        return;
      }
      setCreateOpen(false);
      setTitle("");
      setSeverity("medium");
      setServices("");
      setSummary("");
      await load();
    } catch {
      setFormError("Could not create incident. Check your connection.");
    } finally {
      setBusy(false);
    }
  };

  return (
    <>
      <PageHeader title="Incidents" description="Outages and security incidents - open, track, resolve">
        <Button size="sm" onClick={() => setCreateOpen(true)}>New incident</Button>
      </PageHeader>

      {error && (
        <div className="mb-4 flex flex-wrap items-center justify-between gap-3 rounded-rmd border border-line bg-surface p-4" role="alert">
          <p className="text-label text-ink">{error}</p>
          <Button variant="secondary" size="sm" onClick={() => void load()}>Retry</Button>
        </div>
      )}

      <div className="flex flex-wrap items-center gap-1.5 pb-4">
        {STATUS_FILTERS.map((f) => (
          <button
            key={f}
            type="button"
            onClick={() => setFilter(f)}
            className={`rounded-full border px-3 py-1.5 text-micro font-medium capitalize transition-colors duration-state ease-calm ${
              filter === f ? "border-accent bg-accent-soft text-accent" : "border-line bg-surface text-ink-2 hover:text-ink"
            }`}
          >
            {f}
          </button>
        ))}
      </div>

      {loading && rows.length === 0 ? (
        <SkeletonRows label="Loading incidents…" />
      ) : rows.length === 0 && !error ? (
        <p className="rounded-rmd border border-line bg-surface py-12 text-center text-label text-ink-3">No incidents.</p>
      ) : (
        <div className="flex flex-col gap-3">
          {rows.map((inc) => (
            <div key={inc.id} className="rounded-rmd border border-line bg-surface p-4">
              <div className="flex flex-wrap items-center gap-3">
                <div className="min-w-0 flex-1">
                  <p className="font-medium text-ink">{inc.title}</p>
                  <p className="pt-0.5 text-micro text-ink-3">
                    {inc.affectedServices.length > 0 ? inc.affectedServices.join(", ") : "No services tagged"}
                    {" · "}created {inc.createdAt ? new Date(inc.createdAt).toLocaleString("en-IN") : ""}
                  </p>
                  {inc.summary && <p className="pt-1.5 text-label text-ink-2">{inc.summary}</p>}
                </div>
                <StatusBadge status={inc.severity} />
                <StatusBadge status={inc.status === "in_progress" ? "pending" : inc.status} />
              </div>
              <div className="flex flex-wrap gap-2 pt-3">
                {inc.status === "open" && (
                  <Button variant="secondary" size="sm" onClick={() => transition(inc, "in_progress")}>Start</Button>
                )}
                {inc.status === "in_progress" && (
                  <Button variant="primary" size="sm" onClick={() => transition(inc, "resolved")}>Resolve</Button>
                )}
                {(inc.status === "resolved" || inc.status === "in_progress") && (
                  <Button variant="ghost" size="sm" onClick={() => transition(inc, "closed")}>Close</Button>
                )}
                {inc.status !== "open" && inc.status !== "in_progress" && (
                  <Button variant="secondary" size="sm" onClick={() => transition(inc, "open")}>Reopen</Button>
                )}
              </div>
            </div>
          ))}
          <p className="pt-2 text-micro text-ink-3">Showing {rows.length} of {total} incidents</p>
        </div>
      )}

      <Sheet open={createOpen} onOpenChange={(open) => { if (!open) setCreateOpen(false); }}>
        <div className="flex flex-col gap-4 px-5 pb-8">
          <h2 className="text-body font-semibold text-ink">New incident</h2>
          <Field label="Title">
            <input className={inputClass} value={title} onChange={(e) => setTitle(e.target.value)} placeholder="e.g. Bunny Stream transcoding delayed" />
          </Field>
          <Field label="Severity">
            <select className={selectClass} value={severity} onChange={(e) => setSeverity(e.target.value)}>
              <option value="critical">Critical</option>
              <option value="high">High</option>
              <option value="medium">Medium</option>
              <option value="low">Low</option>
            </select>
          </Field>
          <Field label="Affected services" hint="Comma-separated, e.g. Bunny, Auth, Redis">
            <input className={inputClass} value={services} onChange={(e) => setServices(e.target.value)} placeholder="Bunny, Auth" />
          </Field>
          <Field label="Summary">
            <textarea className={textareaClass} rows={3} value={summary} onChange={(e) => setSummary(e.target.value)} />
          </Field>
          {formError && <p role="alert" className="text-micro font-medium text-error">{formError}</p>}
          <Button fullWidth disabled={busy} onClick={create}>{busy ? "Creating…" : "Create incident"}</Button>
        </div>
      </Sheet>
    </>
  );
}
