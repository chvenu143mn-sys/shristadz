"use client";

import { useCallback, useEffect, useState, type FormEvent } from "react";
import { Edit2, Trash2, RefreshCw } from "lucide-react";
import { PageHeader } from "@/components/admin/PageHeader";
import { DataTable, type Column } from "@/components/admin/DataTable";
import { Button } from "@/lib/ui/Button";
import { Sheet } from "@/lib/ui/Sheet";
import { Field, inputClass, selectClass, textareaClass } from "@/components/admin/form";
import { cn } from "@/utils/cn";
import { useAdminAction } from "@/lib/useAdminAction";
import type { RoutePolicyView } from "@/lib/rate-limit-policy";

const SCOPE_OPTIONS: Array<{ value: string; label: string }> = [
  { value: "admin", label: "Admin (per admin account)" },
  { value: "ip", label: "IP (per trusted client address)" },
  { value: "user", label: "User (per authenticated account)" },
  { value: "global", label: "Global (one counter for this route)" },
];

const CATEGORY_LABELS: Record<string, string> = {
  read: "Read",
  write: "Write",
  expensive: "Expensive",
  auth: "Auth",
  sensitive: "Sensitive",
  destructive: "Destructive",
  webhook: "Webhook",
};

type PolicyRow = RoutePolicyView;

export default function RateLimitsPage() {
  const [policies, setPolicies] = useState<PolicyRow[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [sheetOpen, setSheetOpen] = useState(false);
  const [editing, setEditing] = useState<PolicyRow | null>(null);
  const [search, setSearch] = useState("");
  const [categoryFilter, setCategoryFilter] = useState<string>("all");
  const [sourceFilter, setSourceFilter] = useState<string>("all");

  const action = useAdminAction();

  const loadPolicies = useCallback(() => {
    return fetch("/api/admin-rate-limits")
      .then((res) => {
        if (!res.ok) throw new Error("Failed to load policies");
        return res.json() as Promise<{ policies: PolicyRow[] }>;
      })
      .then((data) => {
        setPolicies(data.policies);
        setError(null);
      })
      .catch((e: any) => {
        setError(e.message);
      })
      .finally(() => {
        setLoading(false);
      });
  }, []);

  const reloadPolicies = useCallback(() => {
    setLoading(true);
    setError(null);
    void loadPolicies();
  }, [loadPolicies]);

  const filtered = policies.filter((p) => {
    if (search && !p.routeKey.toLowerCase().includes(search.toLowerCase()) &&
        !(p.pattern || "").toLowerCase().includes(search.toLowerCase())) return false;
    if (categoryFilter !== "all" && p.category !== categoryFilter) return false;
    if (sourceFilter === "custom" && !p.hasOverride) return false;
    if (sourceFilter === "default" && p.hasOverride) return false;
    return true;
  });

  const stats = {
    total: policies.length,
    overridden: policies.filter((p) => p.hasOverride && p.enabled).length,
    disabledOverride: policies.filter((p) => p.hasOverride && !p.enabled).length,
    usingDefault: policies.filter((p) => !p.hasOverride).length,
  };

  const handleSave = async (input: {
    routeKey: string;
    method: string;
    enabled: boolean;
    limitCount: number;
    windowSeconds: number;
    scope: string;
    category: string;
    notes?: string;
  }) => {
    const res = await action.run("rate-limit-save", {
      url: "/api/admin-rate-limits",
      init: { method: "POST", body: JSON.stringify(input) },
      errorKey: "rate-limit-save",
      fallbackError: "Failed to save policy",
      onSuccess: () => {
        setEditing(null);
        setSheetOpen(false);
        reloadPolicies();
      },
    });
    return res;
  };

  const handleDelete = async (routeKey: string, method: string) => {
    if (!confirm("Remove this custom rate-limit override? The route will fall back to its hardcoded default.")) return;
    const res = await action.run("rate-limit-delete", {
      url: "/api/admin-rate-limits?routeKey=" + encodeURIComponent(routeKey) + "&method=" + encodeURIComponent(method),
      init: { method: "DELETE" },
      errorKey: "rate-limit-delete",
      fallbackError: "Failed to remove policy override",
      onSuccess: () => { setEditing(null); reloadPolicies(); },
    });
    return res;
  };

  useEffect(() => { void loadPolicies(); }, [loadPolicies]);

  const columns: Column<PolicyRow>[] = [
    { key: "routeKey", header: "Route", render: (r) => <div className="font-mono text-micro">{r.routeKey}</div> },
    { key: "pattern", header: "Pattern", render: (r) => <span className="text-micro text-ink-3">{r.pattern}</span> },
    { key: "method", header: "Method", render: (r) => <span className="text-micro uppercase">{r.method}</span> },
    { key: "category", header: "Category", render: (r) => <span className="text-micro">{CATEGORY_LABELS[r.category] || r.category}</span> },
    { key: "limit", header: "Limit", render: (r) => <span className="text-label">{r.limitCount} req / {r.windowSeconds}s</span> },
    { key: "source", header: "Source", className: "w-40", render: (r) => r.hasOverride ? (r.enabled ? <span className="inline-flex items-center gap-1.5 text-micro text-success"><span className="w-2 h-2 rounded-full bg-success" />DB Override</span> : <span className="inline-flex items-center gap-1.5 text-micro text-ink-3"><span className="w-2 h-2 rounded-full bg-ink-3" />Disabled</span>) : <span className="inline-flex items-center gap-1.5 text-micro text-ink-3"><span className="w-2 h-2 rounded-full bg-ink-4" />Default</span> },
    { key: "actions", header: "Actions", className: "w-44 text-right", render: (r) => (<div className="flex justify-end gap-1"><Button size="sm" variant="ghost" onClick={() => { setEditing(r); setSheetOpen(true); }}><Edit2 size={14} /></Button>{r.hasOverride && (<Button size="sm" variant="ghost" onClick={() => handleDelete(r.routeKey, r.method)}><Trash2 size={14} /></Button>)}</div>) },
  ];

  return (
    <div className="space-y-6">
      <PageHeader title="Rate Limits" description="Per-route rate limit policies for the admin panel" />

      <div className="grid gap-4 sm:grid-cols-4">
        <StatCard title="Total Routes" value={stats.total} />
        <StatCard title="DB Override (Active)" value={stats.overridden} color="text-success" />
        <StatCard title="Override (Disabled)" value={stats.disabledOverride} color="text-ink-3" />
        <StatCard title="Using Default" value={stats.usingDefault} color="text-ink-3" />
      </div>

      <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
        <input type="text" placeholder="Search routes..." value={search} onChange={(e) => setSearch(e.target.value)} className={cn(inputClass, "w-full sm:w-64")} />
        <div className="flex items-center gap-2">
          <select value={categoryFilter} onChange={(e) => setCategoryFilter(e.target.value)} className={cn("text-sm", selectClass)}>
            <option value="all">All Categories</option>
            {Object.entries(CATEGORY_LABELS).map(([v, l]) => <option key={v} value={v}>{l}</option>)}
          </select>
          <select value={sourceFilter} onChange={(e) => setSourceFilter(e.target.value)} className={cn("text-sm", selectClass)}>
            <option value="all">All Sources</option>
            <option value="custom">DB Override</option>
            <option value="default">Default Only</option>
          </select>
          <Button size="sm" variant="ghost" onClick={reloadPolicies} disabled={loading}><RefreshCw size={14} className={loading ? "animate-spin" : undefined} /></Button>
        </div>
      </div>

      {error && <div className="rounded-rsm bg-error/10 p-3 text-sm text-error">{error}</div>}

      <DataTable<PolicyRow>
        columns={columns}
        rows={filtered}
        rowKey={(r) => r.routeKey + ":" + r.method}
        empty="No rate limit policies found"
      />

      <Sheet open={sheetOpen} onOpenChange={setSheetOpen}>
        {editing && (
          <PolicyEditor
            key={`${editing.routeKey}:${editing.method}`}
            editing={editing}
            onSave={handleSave}
            onCancel={() => { setEditing(null); setSheetOpen(false); }}
          />
        )}
      </Sheet>
    </div>
  );
}

function StatCard({ title, value, color = "text-ink" }: { title: string; value: number; color?: string }) {
  return (
    <div className="rounded-rsm border border-line bg-surface p-4">
      <div className="text-micro text-ink-3">{title}</div>
      <div className={cn("text-2xl font-bold", color)}>{value}</div>
    </div>
  );
}

function PolicyEditor({
  editing,
  onSave,
  onCancel,
}: {
  editing: PolicyRow;
  onSave: (input: { routeKey: string; method: string; enabled: boolean; limitCount: number; windowSeconds: number; scope: string; category: string; notes?: string }) => Promise<boolean>;
  onCancel: () => void;
}) {
  const [enabled, setEnabled] = useState(editing.hasOverride ? editing.enabled : true);
  const [limitCount, setLimitCount] = useState(editing.limitCount);
  const [windowSeconds, setWindowSeconds] = useState(editing.windowSeconds);
  const [scope, setScope] = useState<string>(editing.scope);
  const [category, setCategory] = useState<string>(editing.category);
  const [notes, setNotes] = useState(editing.notes ?? "");

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    await onSave({ routeKey: editing.routeKey, method: editing.method, enabled, limitCount, windowSeconds, scope, category, notes });
  };

  return (
    <div className="p-6">
      <h2 className="text-label font-bold text-ink">Edit: {editing.routeKey}</h2>
      <p className="mt-1 text-micro text-ink-3">{editing.pattern} ({editing.method.toUpperCase()})</p>
      <form className="mt-4 space-y-4" onSubmit={handleSubmit}>
        <Field label="Enabled" hint="When off, the hardcoded default limit is used.">
          <label className="flex items-center gap-3 cursor-pointer">
            <input type="checkbox" checked={enabled} onChange={(e) => setEnabled(e.target.checked)} className="h-4 w-4 rounded border-line" />
            <span className="text-sm text-ink">Enable custom override</span>
          </label>
        </Field>
        <div className="grid grid-cols-2 gap-4">
          <Field label="Request Limit" hint={editing.hasOverride ? undefined : "Current: " + editing.limitCount + " req / " + editing.windowSeconds + "s"}>
            <input type="number" min={1} max={100000} value={limitCount} onChange={(e) => setLimitCount(Number(e.target.value))} className={inputClass} />
          </Field>
          <Field label="Window (seconds)" hint="Sliding window length">
            <input type="number" min={1} max={86400} value={windowSeconds} onChange={(e) => setWindowSeconds(Number(e.target.value))} className={inputClass} />
          </Field>
        </div>
        <div className="grid grid-cols-2 gap-4">
          <Field label="Scope" hint="Who shares the counter. Each route has its own buckets; Global is one counter for this route across all callers">
            <select value={scope} onChange={(e) => setScope(e.target.value)} className={selectClass}>
              {SCOPE_OPTIONS.map((o) => <option key={o.value} value={o.value}>{o.label}</option>)}
            </select>
          </Field>
          <Field label="Category" hint="Documentation only — does not change enforcement">
            <select value={category} onChange={(e) => setCategory(e.target.value)} className={selectClass}>
              {Object.entries(CATEGORY_LABELS).map(([v, l]) => <option key={v} value={v}>{l}</option>)}
            </select>
          </Field>
        </div>
        <Field label="Notes (optional)">
          <textarea value={notes} onChange={(e) => setNotes(e.target.value)} className={cn(textareaClass, "resize-y")} placeholder="Why this limit was chosen..." rows={3} />
        </Field>
        <div className="flex justify-end gap-2 pt-2">
          <Button size="sm" variant="ghost" type="button" onClick={onCancel}>Cancel</Button>
          <Button size="sm" type="submit">Save</Button>
        </div>
      </form>
    </div>
  );
}
