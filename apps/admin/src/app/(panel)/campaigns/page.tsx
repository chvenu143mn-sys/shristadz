"use client";

import { SkeletonRows } from "@/components/admin/Skeleton";
import { useCallback, useEffect, useState } from "react";
import { PageHeader } from "@/components/admin/PageHeader";
import { DataTable, type Column } from "@/components/admin/DataTable";
import { StatusBadge } from "@/components/admin/StatusBadge";
import { StatCard } from "@/components/admin/StatCard";
import { Field, inputClass, textareaClass } from "@/components/admin/form";
import { Button } from "@/lib/ui/Button";

type CampaignRow = {
  id: string;
  title: string;
  audience: string;
  status: string;
  schedule_at: string | null;
  created_by: string;
  approved_by: string | null;
  created_at: string;
  batch_size: number;
};

const STATUS_TONE: Record<string, "active" | "pending" | "revoked" | "suspended"> = {
  draft: "pending",
  pending_approval: "pending",
  approved: "active",
  scheduled: "active",
  sending: "active",
  completed: "active",
  cancelled: "revoked",
  expired: "suspended",
};

function fmt(iso: string | null): string {
  if (!iso) return "—";
  return new Date(iso).toLocaleDateString("en-IN", { day: "numeric", month: "short", hour: "2-digit", minute: "2-digit" });
}

type CampaignStats = {
  campaign_id: string;
  notifications: number;
  inapp_read: number;
  deliveries: number;
  accepted: number;
  failed: number;
  opened: number;
  clicked: number;
};

export default function CampaignsPage() {
  const [rows, setRows] = useState<CampaignRow[]>([]);
  const [stats, setStats] = useState<Record<string, CampaignStats>>({});
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const [title, setTitle] = useState("");
  const [body, setBody] = useState("");
  const [destination, setDestination] = useState("");
  const [audience, setAudience] = useState<"all" | "specific" | "test">("all");
  const [userIds, setUserIds] = useState("");
  const [testUserId, setTestUserId] = useState("");
  const [scheduleAt, setScheduleAt] = useState("");
  const [throttleMs, setThrottleMs] = useState("0");
  const [busy, setBusy] = useState(false);

  const load = useCallback(() => {
    fetch("/api/campaigns", { cache: "no-store" })
      .then(async (res) => {
        if (!res.ok) throw new Error("load");
        const data = await res.json();
        setRows(data.campaigns ?? []);
      })
      .catch(() => setError("Couldn't load campaigns"));
    fetch("/api/campaigns/stats", { cache: "no-store" })
      .then(async (res) => {
        if (!res.ok) return;
        const data = await res.json();
        const map: Record<string, CampaignStats> = {};
        for (const s of (data.stats ?? []) as CampaignStats[]) map[s.campaign_id] = s;
        setStats(map);
      })
      .catch(() => {});
  }, []);

  useEffect(() => {
    load();
  }, [load]);

  async function create() {
    if (!title.trim() || !body.trim()) { setError("title and body required"); return; }
    if (audience === "test" && !testUserId.trim()) { setError("test user id required"); return; }
    setBusy(true);
    setError(null);
    try {
      const ids = userIds.split(",").map((s) => s.trim()).filter(Boolean);
      const res = await fetch("/api/campaigns", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          title, body,
          destination: destination.trim() || null,
          audience,
          userIds: audience === "test" ? [testUserId.trim()] : audience === "specific" ? ids : [],
          batchSize: 500,
          throttleMs: Number(throttleMs) || 0,
          scheduleAt: scheduleAt || null,
          timezone: "UTC",
        }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) { setError(data?.error ?? "create failed"); return; }
      setTitle(""); setBody(""); setDestination(""); setUserIds(""); setTestUserId(""); setScheduleAt(""); setThrottleMs("0");
      load();
    } catch {
      setError("create failed");
    } finally {
      setBusy(false);
    }
  }

  async function act(id: string, action: string, extra?: Record<string, unknown>) {
    setError(null);
    try {
      const res = await fetch(`/api/campaigns/${id}`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ action, ...extra }),
      });
      if (!res.ok) { const d = await res.json().catch(() => ({})); setError(d?.error ?? "action failed"); return; }
      load();
    } catch {
      setError("action failed");
    }
  }

  const columns: Column<CampaignRow>[] = [
    { key: "title", header: "Title", width: 180, render: (r) => <span className="font-medium text-ink">{r.title}</span> },
    { key: "audience", header: "Audience", width: 80, render: (r) => <span className="text-ink-2">{r.audience}</span> },
    { key: "status", header: "Status", width: 120, render: (r) => <StatusBadge status={STATUS_TONE[r.status] ?? "pending"} /> },
    { key: "notifications", header: "Sent", width: 70, render: (r) => <span className="text-ink-2">{stats[r.id]?.notifications ?? 0}</span> },
    { key: "accepted", header: "Accepted", width: 80, render: (r) => <span className="text-ink-2">{stats[r.id]?.accepted ?? 0}</span> },
    { key: "opened", header: "Opened", width: 70, render: (r) => <span className="text-ink-2">{stats[r.id]?.opened ?? 0}</span> },
    { key: "clicked", header: "Clicked", width: 70, render: (r) => <span className="text-ink-2">{stats[r.id]?.clicked ?? 0}</span> },
    { key: "inapp", header: "In-app read", width: 80, render: (r) => <span className="text-ink-2">{stats[r.id]?.inapp_read ?? 0}</span> },
    { key: "schedule", header: "Scheduled", width: 140, render: (r) => <span className="text-ink-3">{fmt(r.schedule_at)}</span> },
    {
      key: "actions", header: "Actions", width: 260,
      render: (r) => (
        <div className="flex gap-1.5">
          {["draft"].includes(r.status) && (
            <Button size="sm" variant="secondary" onClick={() => act(r.id, "submit")}>Submit</Button>
          )}
          {r.status === "pending_approval" && (
            <Button size="sm" onClick={() => act(r.id, "approve")}>Approve</Button>
          )}
          {["approved", "scheduled"].includes(r.status) && (
            <Button size="sm" variant="secondary" onClick={() => {
              const when = window.prompt("Schedule at (ISO):") ?? "";
              if (when) act(r.id, "schedule", { scheduleAt: new Date(when).toISOString(), timezone: "UTC" });
            }}>Schedule</Button>
          )}
          {["draft", "pending_approval", "approved", "scheduled", "sending"].includes(r.status) && (
            <Button size="sm" variant="secondary" onClick={() => act(r.id, "cancel")}>Cancel</Button>
          )}
        </div>
      ),
    },
  ];

  return (
    <>
      <PageHeader title="Campaigns" description="Draft → approval → schedule → delivery (audited, admin-only)" />

      <section className="rounded-rmd border border-line bg-surface p-5">
        <h2 className="pb-4 text-body font-semibold text-ink">New campaign</h2>
        <div className="flex flex-col gap-4">
          <div className="grid gap-4 md:grid-cols-2">
            <Field label="Audience">
              <select value={audience} onChange={(e) => setAudience(e.target.value as typeof audience)} className={inputClass}>
                <option value="all">All users</option>
                <option value="specific">Specific user IDs</option>
                <option value="test">Test only</option>
              </select>
            </Field>
            {audience === "specific" && (
              <Field label="User IDs (comma-separated)">
                <input value={userIds} onChange={(e) => setUserIds(e.target.value)} placeholder="uuid,uuid" className={inputClass} />
              </Field>
            )}
            {audience === "test" && (
              <Field label="Test user id">
                <input value={testUserId} onChange={(e) => setTestUserId(e.target.value)} placeholder="uuid" className={inputClass} />
              </Field>
            )}
          </div>
          <Field label="Title"><input value={title} onChange={(e) => setTitle(e.target.value)} placeholder="Campaign title" maxLength={120} className={inputClass} /></Field>
          <Field label="Body"><textarea rows={3} value={body} onChange={(e) => setBody(e.target.value)} placeholder="Message" maxLength={500} className={textareaClass} /></Field>
          <Field label="Destination (relative path, e.g. /activity)">
            <input value={destination} onChange={(e) => setDestination(e.target.value)} placeholder="/activity" className={inputClass} />
          </Field>
          <div className="grid gap-4 md:grid-cols-2">
            <Field label="Schedule at (ISO; blank = send when approved)">
              <input type="datetime-local" value={scheduleAt} onChange={(e) => setScheduleAt(e.target.value)} className={inputClass} />
            </Field>
            <Field label="Throttle (ms between batches)">
              <input type="number" value={throttleMs} onChange={(e) => setThrottleMs(e.target.value)} min={0} max={600000} className={inputClass} />
            </Field>
          </div>
          <div className="flex items-center gap-3">
            <Button onClick={create} disabled={busy}>{busy ? "Creating…" : "Create draft"}</Button>
            {error && <span className="text-label text-error">{error}</span>}
          </div>
        </div>
      </section>

      <section className="mt-4 rounded-rmd border border-line bg-surface p-5">
        <h2 className="pb-3 text-body font-semibold text-ink">Campaigns</h2>
        <div className="grid grid-cols-2 gap-3 pb-5 lg:grid-cols-4">
          <StatCard label="Total" value={String(rows.length)} />
          <StatCard label="Draft" value={String(rows.filter((r) => r.status === "draft").length)} />
          <StatCard label="Pending approval" value={String(rows.filter((r) => r.status === "pending_approval").length)} />
          <StatCard label="Scheduled/sending" value={String(rows.filter((r) => ["scheduled", "sending"].includes(r.status)).length)} />
        </div>
        {loading ? (
          <SkeletonRows label="Loading campaigns…" compact />
        ) : rows.length === 0 ? (
          <p className="py-8 text-center text-micro text-ink-3">No campaigns yet</p>
        ) : (
          <DataTable columns={columns} rows={rows} rowKey={(r) => r.id} empty="No campaigns" />
        )}
      </section>
    </>
  );
}
