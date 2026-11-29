"use client";

import { useCallback, useEffect, useMemo, useState, type FormEvent } from "react";
import { Edit2, RotateCcw, RefreshCw } from "lucide-react";
import { PageHeader } from "@/components/admin/PageHeader";
import { DataTable, type Column } from "@/components/admin/DataTable";
import { Button } from "@/lib/ui/Button";
import { Sheet } from "@/lib/ui/Sheet";
import { Field, inputClass, selectClass, textareaClass } from "@/components/admin/form";
import { cn } from "@/utils/cn";
import type { RoutePolicyView } from "@/lib/rate-limit-policy";
import { reportAdminError } from "@/lib/admin-telemetry";

const SCOPE_OPTIONS: Array<{ value: string; label: string }> = [
  { value: "admin", label: "Admin (per admin account)" },
  { value: "ip", label: "IP (per trusted client address)" },
  { value: "user", label: "User (per authenticated account)" },
  { value: "global", label: "Global (one counter for this route)" },
];

const CATEGORY_LABELS: Record<string, string> = {
  read: "Read",
  write: "Write",
  search: "Search",
  analytics: "Analytics",
  auth: "Auth",
  upload: "Upload",
  comment: "Comment",
  bulk: "Bulk",
  purge: "Purge",
  health: "Health",
  webhook: "Webhook",
  expensive: "Expensive",
  sensitive: "Sensitive",
  destructive: "Destructive",
};

const METHOD_OPTIONS = ["GET", "POST", "PATCH", "DELETE", "PUT", "*"] as const;

type PolicyRow = RoutePolicyView;

type Summary = {
  total: number;
  overridden: number;
  usingDefault: number;
  orphaned: number;
  main: number;
  admin: number;
};

type RegistrySummary = {
  main: { routes: number; methods: number; keys: number };
  admin: { routes: number; methods: number; keys: number };
};

const EMPTY_SUMMARY: Summary = {
  total: 0,
  overridden: 0,
  usingDefault: 0,
  orphaned: 0,
  main: 0,
  admin: 0,
};

function formatLimit(limit: number, windowSeconds: number): string {
  return `${limit} req / ${windowSeconds}s`;
}

export default function RateLimitsPage() {
  const [policies, setPolicies] = useState<PolicyRow[]>([]);
  const [summary, setSummary] = useState<Summary>(EMPTY_SUMMARY);
  const [registry, setRegistry] = useState<RegistrySummary | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [sheetOpen, setSheetOpen] = useState(false);
  const [editing, setEditing] = useState<PolicyRow | null>(null);
  const [resetTarget, setResetTarget] = useState<PolicyRow | null>(null);
  const [search, setSearch] = useState("");
  const [appFilter, setAppFilter] = useState<string>("all");
  const [methodFilter, setMethodFilter] = useState<string>("all");
  const [categoryFilter, setCategoryFilter] = useState<string>("all");
  const [sourceFilter, setSourceFilter] = useState<string>("all");

  async function runAction(
    key: string,
    request: {
      url: string;
      init?: RequestInit;
      onSuccess?: () => void;
    }
  ): Promise<boolean> {
    try {
      const res = await fetch(request.url, request.init);
      if (!res.ok) {
        reportAdminError(
          new Error(`Request failed (${res.status}) for ${request.url}`),
          "security/rate-limits",
          "action"
        );
        return false;
      }
      request.onSuccess?.();
      return true;
    } catch (err) {
      reportAdminError(err, "security/rate-limits");
      return false;
    }
  }

  const loadPolicies = useCallback(() => {
    const params = new URLSearchParams();
    if (appFilter !== "all") params.set("app", appFilter);
    if (methodFilter !== "all") params.set("method", methodFilter);
    if (categoryFilter !== "all") params.set("category", categoryFilter);
    if (sourceFilter !== "all") params.set("status", sourceFilter);
    const query = params.toString();

    return fetch(`/api/admin-rate-limits${query ? `?${query}` : ""}`)
      .then((res) => {
        if (!res.ok) throw new Error("Failed to load policies");
        return res.json() as Promise<{
          policies: PolicyRow[];
          summary: Summary;
          registry: RegistrySummary;
        }>;
      })
      .then((data) => {
        setPolicies(data.policies);
        setSummary(data.summary ?? EMPTY_SUMMARY);
        setRegistry(data.registry ?? null);
        setError(null);
      })
      .catch((e: unknown) => {
        setError(e instanceof Error ? e.message : "Failed to load policies");
      })
      .finally(() => {
        setLoading(false);
      });
  }, [appFilter, methodFilter, categoryFilter, sourceFilter]);

  const reloadPolicies = useCallback(() => {
    setLoading(true);
    setError(null);
    void loadPolicies();
  }, [loadPolicies]);

  const filtered = useMemo(() => {
    if (!search) return policies;
    const q = search.toLowerCase();
    return policies.filter(
      (p) =>
        p.routeKey.toLowerCase().includes(q) ||
        p.pattern.toLowerCase().includes(q) ||
        (p.notes ?? "").toLowerCase().includes(q)
    );
  }, [policies, search]);

  const handleSave = async (input: {
    app: string;
    routeKey: string;
    method: string;
    enabled: boolean;
    limitCount: number;
    windowSeconds: number;
    scope: string;
    category: string;
    notes?: string;
  }) => {
    const previousMethod = editing?.overrideMethod;
    const res = await runAction("rate-limit-save", {
      url: "/api/admin-rate-limits",
      init: { method: "POST", body: JSON.stringify(input) },
      onSuccess: () => {
        setEditing(null);
        setSheetOpen(false);
      },
    });
    if (!res) return res;

    // Moving an existing override to a different method is one logical edit:
    // remove the old row so the route does not end up with two overrides.
    if (
      previousMethod &&
      previousMethod.toUpperCase() !== input.method.toUpperCase() &&
      editing
    ) {
      await runAction("rate-limit-delete-old", {
        url:
          "/api/admin-rate-limits?app=" +
          encodeURIComponent(editing.app) +
          "&routeKey=" +
          encodeURIComponent(editing.routeKey) +
          "&method=" +
          encodeURIComponent(previousMethod),
        init: { method: "DELETE" },
      });
    }

    reloadPolicies();
    return res;
  };

  const askReset = (row: PolicyRow) => {
    if (!row.hasOverride) return;
    setResetTarget(row);
  };

  const confirmReset = async () => {
    const row = resetTarget;
    if (!row) return;
    setResetTarget(null);
    await runAction("rate-limit-reset", {
      url:
        "/api/admin-rate-limits?app=" +
        encodeURIComponent(row.app) +
        "&routeKey=" +
        encodeURIComponent(row.routeKey) +
        "&method=" +
        encodeURIComponent(row.overrideMethod ?? row.method),
      init: { method: "DELETE" },
      onSuccess: () => {
        setEditing(null);
      },
    });
    reloadPolicies();
  };

  useEffect(() => {
    void loadPolicies();
  }, [loadPolicies]);

  const columns: Column<PolicyRow>[] = [
    {
      key: "app",
      header: "App",
      className: "w-20",
      render: (r) => (
        <span className="text-micro uppercase tracking-wide text-ink-3">{r.app}</span>
      ),
    },
    {
      key: "routeKey",
      header: "Route",
      render: (r) => (
        <div>
          <div className="font-mono text-micro">{r.routeKey}</div>
          {r.orphaned && (
            <div className="text-micro text-error">orphaned DB row</div>
          )}
        </div>
      ),
    },
    {
      key: "pattern",
      header: "Pattern",
      render: (r) => <span className="text-micro text-ink-3">{r.pattern}</span>,
    },
    {
      key: "method",
      header: "Method",
      className: "w-20",
      render: (r) => <span className="text-micro uppercase">{r.method}</span>,
    },
    {
      key: "category",
      header: "Category",
      render: (r) => (
        <span className="text-micro">{CATEGORY_LABELS[r.category] ?? r.category}</span>
      ),
    },
    {
      key: "limit",
      header: "Effective limit",
      render: (r) => (
        <div>
          <div className="text-label">{formatLimit(r.limitCount, r.windowSeconds)}</div>
          <div className="text-micro text-ink-3">
            {r.hasOverride
              ? `default ${formatLimit(r.defaultLimit, r.defaultWindowSeconds)}`
              : "hardcoded default"}
          </div>
        </div>
      ),
    },
    {
      key: "scope",
      header: "Scope",
      className: "w-24",
      render: (r) => <span className="text-micro uppercase">{r.scope}</span>,
    },
    {
      key: "source",
      header: "Source",
      className: "w-36",
      render: (r) =>
        r.orphaned ? (
          <span className="inline-flex items-center gap-1.5 text-micro text-error">
            <span className="h-2 w-2 rounded-full bg-error" />
            Orphaned
          </span>
        ) : r.hasOverride ? (
          <span className="inline-flex items-center gap-1.5 text-micro text-success">
            <span className="h-2 w-2 rounded-full bg-success" />
            DB Override
          </span>
        ) : (
          <span className="inline-flex items-center gap-1.5 text-micro text-ink-3">
            <span className="h-2 w-2 rounded-full bg-ink-4" />
            Default
          </span>
        ),
    },
    {
      key: "actions",
      header: "Actions",
      className: "w-44 text-right",
      render: (r) => (
        <div className="flex justify-end gap-1">
          <Button
            size="sm"
            variant="ghost"
            title={r.orphaned ? "Edit orphaned row" : "Edit policy"}
            onClick={() => {
              setEditing(r);
              setSheetOpen(true);
            }}
          >
            <Edit2 size={14} />
          </Button>
          {r.hasOverride && (
            <Button
              size="sm"
              variant="ghost"
              title="Reset to hardcoded default"
              onClick={() => askReset(r)}
            >
              <RotateCcw size={14} />
            </Button>
          )}
        </div>
      ),
    },
  ];

  return (
    <div className="space-y-6">
      <PageHeader
        title="Rate Limits"
        description="Per-route rate limit policies for the main app and the admin panel. Changes are stored in the database and applied at runtime — no redeploy."
      />

      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <StatCard title="Registered route methods" value={summary.total} />
        <StatCard title="Active DB overrides" value={summary.overridden} color="text-success" />
        <StatCard title="Using default" value={summary.usingDefault} color="text-ink-3" />
        <StatCard
          title="Orphaned rows"
          value={summary.orphaned}
          color={summary.orphaned > 0 ? "text-error" : "text-ink-3"}
        />
      </div>

      {registry && (
        <div className="rounded-rsm border border-line bg-surface p-4 text-micro text-ink-3">
          Registry coverage: <span className="text-ink">{registry.main.routes}</span> main-app
          route patterns / <span className="text-ink">{registry.main.methods}</span> method policies
          · <span className="text-ink">{registry.admin.routes}</span> admin route patterns /{" "}
          <span className="text-ink">{registry.admin.methods}</span> method policies. Every API
          route file must be classified in <span className="font-mono">rate-limit-registry.ts</span>;
          {" "}
          <span className="font-mono">npm run verify:rate-limits</span> fails the build otherwise.
        </div>
      )}

      <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
        <input
          type="text"
          placeholder="Search routes..."
          value={search}
          onChange={(e) => setSearch(e.target.value)}
          className={cn(inputClass, "w-full sm:w-64")}
        />
        <div className="flex flex-wrap items-center gap-2">
          <select
            value={appFilter}
            onChange={(e) => setAppFilter(e.target.value)}
            className={cn("text-sm", selectClass)}
            aria-label="Application filter"
          >
            <option value="all">All apps</option>
            <option value="main">Main app</option>
            <option value="admin">Admin app</option>
          </select>
          <select
            value={methodFilter}
            onChange={(e) => setMethodFilter(e.target.value)}
            className={cn("text-sm", selectClass)}
            aria-label="Method filter"
          >
            <option value="all">All methods</option>
            {METHOD_OPTIONS.map((m) => (
              <option key={m} value={m}>
                {m}
              </option>
            ))}
          </select>
          <select
            value={categoryFilter}
            onChange={(e) => setCategoryFilter(e.target.value)}
            className={cn("text-sm", selectClass)}
            aria-label="Category filter"
          >
            <option value="all">All categories</option>
            {Object.entries(CATEGORY_LABELS).map(([v, l]) => (
              <option key={v} value={v}>
                {l}
              </option>
            ))}
          </select>
          <select
            value={sourceFilter}
            onChange={(e) => setSourceFilter(e.target.value)}
            className={cn("text-sm", selectClass)}
            aria-label="Source filter"
          >
            <option value="all">All sources</option>
            <option value="override">DB Override</option>
            <option value="default">Default only</option>
            <option value="orphaned">Orphaned</option>
          </select>
          <Button size="sm" variant="ghost" onClick={reloadPolicies} disabled={loading}>
            <RefreshCw size={14} className={loading ? "animate-spin" : undefined} />
          </Button>
        </div>
      </div>

      {error && <div className="rounded-rsm bg-error/10 p-3 text-sm text-error">{error}</div>}

      <DataTable<PolicyRow>
        columns={columns}
        rows={filtered}
        rowKey={(r) => `${r.app}:${r.routeKey}:${r.method}`}
        empty="No rate limit policies found"
      />

      <Sheet open={sheetOpen} onOpenChange={setSheetOpen}>
        {editing && (
          <PolicyEditor
            key={`${editing.app}:${editing.routeKey}:${editing.method}`}
            editing={editing}
            onSave={handleSave}
            onCancel={() => {
              setEditing(null);
              setSheetOpen(false);
            }}
          />
        )}
      </Sheet>

      <Sheet
        open={resetTarget !== null}
        onOpenChange={(open) => {
          if (!open) setResetTarget(null);
        }}
      >
        {resetTarget && (
          <div className="p-6">
            <h2 className="text-label font-bold text-ink">
              Reset {resetTarget.app}/{resetTarget.routeKey} {resetTarget.method}?
            </h2>
            <p className="mt-2 text-micro text-ink-2">
              The database override will be deleted and the hardcoded default (
              {formatLimit(resetTarget.defaultLimit, resetTarget.defaultWindowSeconds)}) takes effect
              within ~30s.
            </p>
            <div className="mt-4 flex gap-2">
              <Button variant="secondary" fullWidth onClick={() => setResetTarget(null)}>
                Keep override
              </Button>
              <Button
                variant="primary"
                fullWidth
                className="bg-like text-white hover:brightness-110"
                onClick={() => void confirmReset()}
              >
                Reset to default
              </Button>
            </div>
          </div>
        )}
      </Sheet>
    </div>
  );
}

function StatCard({
  title,
  value,
  color = "text-ink",
}: {
  title: string;
  value: number;
  color?: string;
}) {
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
  onSave: (input: {
    app: string;
    routeKey: string;
    method: string;
    enabled: boolean;
    limitCount: number;
    windowSeconds: number;
    scope: string;
    category: string;
    notes?: string;
  }) => Promise<boolean>;
  onCancel: () => void;
}) {
  const [enabled, setEnabled] = useState(editing.hasOverride ? editing.enabled : true);
  const [method, setMethod] = useState<string>(editing.overrideMethod ?? editing.method);
  const [limitCount, setLimitCount] = useState(editing.limitCount);
  const [windowSeconds, setWindowSeconds] = useState(editing.windowSeconds);
  const [scope, setScope] = useState<string>(editing.scope);
  const [category, setCategory] = useState<string>(editing.category);
  const [notes, setNotes] = useState(editing.notes ?? "");

  const methodOptions = useMemo(() => {
    const declared = editing.methods.length > 0 ? editing.methods : [editing.method];
    return Array.from(new Set([...declared, editing.method, "*"]));
  }, [editing.method, editing.methods]);

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    await onSave({
      app: editing.app,
      routeKey: editing.routeKey,
      method,
      enabled,
      limitCount,
      windowSeconds,
      scope,
      category,
      notes,
    });
  };

  const previewLimit = enabled ? limitCount : editing.defaultLimit;
  const previewWindow = enabled ? windowSeconds : editing.defaultWindowSeconds;
  const previewScope = enabled ? scope : editing.defaultScope;

  return (
    <div className="p-6">
      <h2 className="text-label font-bold text-ink">Edit: {editing.routeKey}</h2>
      <p className="mt-1 text-micro text-ink-3">
        {editing.app} · {editing.pattern} ({method.toUpperCase()})
        {editing.orphaned && " · orphaned row (key no longer in the registry)"}
      </p>

      <div className="mt-4 rounded-rsm border border-line bg-surface-2 p-3 text-micro">
        <div className="font-semibold text-ink">Effective policy preview</div>
        <div className="mt-1 text-ink-2">
          {formatLimit(previewLimit, previewWindow)} · scope {previewScope} ·{" "}
          {enabled ? "DB override" : "hardcoded default"}
        </div>
        <div className="mt-1 text-ink-3">
          Hardcoded default: {formatLimit(editing.defaultLimit, editing.defaultWindowSeconds)} ·
          scope {editing.defaultScope}
        </div>
        <div className="mt-1 text-ink-3">
          Applies to {editing.app === "main" ? "the main app" : "the admin app"} within ~30s
          (policy cache TTL). Admin-app changes are also picked up by that app&apos;s own cache.
        </div>
      </div>

      <form className="mt-4 space-y-4" onSubmit={handleSubmit}>
        <Field label="Enabled" hint="When off, the hardcoded default limit is used.">
          <label className="flex cursor-pointer items-center gap-3">
            <input
              type="checkbox"
              checked={enabled}
              onChange={(e) => setEnabled(e.target.checked)}
              className="h-4 w-4 rounded border-line"
            />
            <span className="text-sm text-ink">Enable custom override</span>
          </label>
        </Field>

        <div className="grid grid-cols-2 gap-4">
          <Field
            label="Method"
            hint={
              editing.overrideMethod && method !== editing.overrideMethod
                ? "Saving moves the override; the old method row is removed."
                : "The method this override applies to. * covers every method without its own row."
            }
          >
            <select
              value={method}
              onChange={(e) => setMethod(e.target.value)}
              className={selectClass}
            >
              {methodOptions.map((m) => (
                <option key={m} value={m}>
                  {m}
                </option>
              ))}
            </select>
          </Field>
          <Field label="Scope" hint="Who shares the counter. Global is one counter for this route across all callers.">
            <select value={scope} onChange={(e) => setScope(e.target.value)} className={selectClass}>
              {SCOPE_OPTIONS.map((o) => (
                <option key={o.value} value={o.value}>
                  {o.label}
                </option>
              ))}
            </select>
          </Field>
        </div>

        <div className="grid grid-cols-2 gap-4">
          <Field label="Request limit" hint={`Default: ${editing.defaultLimit}`}>
            <input
              type="number"
              min={1}
              max={100000}
              value={limitCount}
              onChange={(e) => setLimitCount(Number(e.target.value))}
              className={inputClass}
            />
          </Field>
          <Field label="Window (seconds)" hint={`Default: ${editing.defaultWindowSeconds}`}>
            <input
              type="number"
              min={1}
              max={86400}
              value={windowSeconds}
              onChange={(e) => setWindowSeconds(Number(e.target.value))}
              className={inputClass}
            />
          </Field>
        </div>

        <Field label="Category" hint="Documentation only — does not change enforcement.">
          <select
            value={category}
            onChange={(e) => setCategory(e.target.value)}
            className={selectClass}
          >
            {Object.entries(CATEGORY_LABELS)
              .filter(([value]) =>
                editing.app === "main"
                  ? true
                  : [
                      "read",
                      "write",
                      "expensive",
                      "auth",
                      "sensitive",
                      "destructive",
                      "webhook",
                    ].includes(value)
              )
              .map(([v, l]) => (
                <option key={v} value={v}>
                  {l}
                </option>
              ))}
          </select>
        </Field>

        <Field label="Notes (optional)">
          <textarea
            value={notes}
            onChange={(e) => setNotes(e.target.value)}
            className={cn(textareaClass, "resize-y")}
            placeholder="Why this limit was chosen..."
            rows={3}
          />
        </Field>

        <div className="flex justify-end gap-2 pt-2">
          <Button size="sm" variant="ghost" type="button" onClick={onCancel}>
            Cancel
          </Button>
          <Button size="sm" type="submit">
            Save
          </Button>
        </div>
      </form>
    </div>
  );
}
