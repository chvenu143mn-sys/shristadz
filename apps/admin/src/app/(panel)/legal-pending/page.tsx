"use client";

import { SkeletonRows } from "@/components/admin/Skeleton";
import { useCallback, useEffect, useState } from "react";
import { PageHeader } from "@/components/admin/PageHeader";
import { DataTable, type Column } from "@/components/admin/DataTable";
import { StatusBadge } from "@/components/admin/StatusBadge";
import { Badge } from "@/lib/ui/Badge";
import { StatCard } from "@/components/admin/StatCard";
import { Avatar } from "@/lib/ui/Avatar";
import { Search } from "lucide-react";
import { cn } from "@/utils/cn";
import { reportAdminError } from "@/lib/admin-telemetry";

const filters = ["all", "BLOCK", "PROMPT"] as const;

type PendingRow = {
  id: string;
  userId: string;
  user: { id: string; name: string | null; username: string; email: string | null; image: string | null } | null;
  userLabel: string;
  handle: string;
  email: string | null;
  requiredVersionId: string;
  version: string;
  changeSeverity: string | null;
  documentId: string | null;
  documentSlug: string;
  documentTitle: string;
  documentType: string;
  audience: string;
  behavior: "BLOCK" | "PROMPT";
  isBlock: boolean;
  status: string;
  createdAt: string;
  createdAtLabel: string;
  daysPending: number;
  daysPendingLabel: string;
};

type Stats = { total: number; block: number; prompt: number; totalSampled?: number };

export default function LegalPendingPage() {
  const [rows, setRows] = useState<PendingRow[]>([]);
  const [total, setTotal] = useState(0);
  const [stats, setStats] = useState<Stats | null>(null);
  const [loading, setLoading] = useState(true);
  const [q, setQ] = useState("");
  const [filter, setFilter] = useState<(typeof filters)[number]>("all");
  const [page, setPage] = useState(1);

  const load = useCallback(async () => {
    setLoading(true);
    try {
      const params = new URLSearchParams();
      if (q.trim()) params.set("q", q.trim());
      if (filter !== "all") params.set("behavior", filter);
      params.set("page", String(page));
      params.set("limit", "50");
      const res = await fetch(`/api/legal/pending?${params}`, { cache: "no-store" });
      if (res.ok) {
        const data = await res.json();
        setRows(data.pending ?? []);
        setTotal(data.total ?? 0);
        setStats(data.stats ?? null);
      }
    } catch (err) {
      reportAdminError(err, "legal-pending");
    } finally {
      setLoading(false);
    }
  }, [q, filter, page]);

  useEffect(() => {
    const t = setTimeout(load, 250);
    return () => clearTimeout(t);
  }, [load]);

  const columns: Column<PendingRow>[] = [
    {
      key: "user",
      header: "User",
      width: 200,
      render: (r) => (
        <div className="flex items-center gap-2.5">
          <Avatar alt={r.userLabel} size={28} />
          <div className="min-w-0">
            <p className="truncate text-label font-medium text-ink">{r.userLabel}</p>
            <p className="truncate text-micro text-ink-3">{r.handle}</p>
          </div>
        </div>
      ),
    },
    {
      key: "document",
      header: "Document",
      width: 240,
      render: (r) => (
        <div className="min-w-0">
          <p className="truncate font-medium text-ink" title={r.documentTitle}>
            {r.documentTitle}
          </p>
          <p className="truncate text-micro text-ink-3">
            /{r.documentSlug} · {r.version}
          </p>
        </div>
      ),
    },
    {
      key: "behavior",
      header: "Behavior",
      width: 110,
      render: (r) => (
        <Badge variant={r.behavior === "BLOCK" ? "default" : "muted"} className={r.behavior === "BLOCK" ? "border-like/30 bg-like/10 text-error" : ""}>
          {r.behavior}
        </Badge>
      ),
    },
    {
      key: "severity",
      header: "Severity",
      width: 110,
      render: (r) => (r.changeSeverity ? <StatusBadge status={r.changeSeverity.toLowerCase()} /> : <span className="text-ink-3"> - </span>),
    },
    {
      key: "pending",
      header: "Pending since",
      width: 160,
      render: (r) => (
        <div>
          <p className="text-ink-2">{r.createdAtLabel}</p>
          <p className="text-micro text-ink-3">{r.daysPendingLabel}</p>
        </div>
      ),
    },
    {
      key: "status",
      header: "Status",
      width: 110,
      render: (r) => <StatusBadge status={r.status} />,
    },
  ];

  return (
    <>
      <PageHeader
        title="Legal pending"
        description="legal_reacceptance_requirements (PENDING)  -  BLOCK vs PROMPT per legal_documents.default_reacceptance_behavior"
      />

      <div className="grid grid-cols-2 gap-3 pb-6 lg:grid-cols-4">
        <StatCard label="Pending (total)" value={stats ? String(stats.total) : " - "} />
        <StatCard label="BLOCK (hard)" value={stats ? String(stats.block) : " - "} />
        <StatCard label="PROMPT (soft)" value={stats ? String(stats.prompt) : " - "} />
        <StatCard label="Source" value="reacceptance" />
      </div>

      <div className="flex flex-wrap items-center gap-3 pb-4">
        <div className="relative w-full max-w-sm">
          <Search size={15} className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-ink-3" />
          <input
            type="search"
            value={q}
            onChange={(e) => {
              setQ(e.target.value);
              setPage(1);
            }}
            placeholder="Search user, document, version"
            className="h-9 w-full rounded-rsm border border-line bg-surface pl-9 pr-3 text-label text-ink placeholder:text-ink-3 focus:border-accent focus:outline-none"
          />
        </div>
        <div className="flex gap-1.5">
          {filters.map((f) => (
            <button
              key={f}
              type="button"
              onClick={() => {
                setFilter(f);
                setPage(1);
              }}
              className={cn(
                "rounded-full border px-3 py-1.5 text-micro font-medium capitalize transition-colors duration-state ease-calm",
                filter === f ? "border-accent bg-accent-soft text-accent" : "border-line bg-surface text-ink-2 hover:text-ink"
              )}
            >
              {f === "all" ? "all" : f}
            </button>
          ))}
        </div>
      </div>

      {loading && rows.length === 0 ? (
        <SkeletonRows label="Loading pending re-acceptances…" />
      ) : (
        <>
          <DataTable columns={columns} rows={rows} rowKey={(r) => r.id} virtual empty="No pending re-acceptances  -  publish with requires_reacceptance to generate rows" />
          <div className="flex items-center justify-between pt-3">
            <p className="text-micro text-ink-3">
              Showing {rows.length} of {total} pending · BLOCK = must accept before app use, PROMPT = in-app modal
            </p>
            <div className="flex items-center gap-2">
              <button
                type="button"
                disabled={page <= 1}
                onClick={() => setPage((p) => Math.max(1, p - 1))}
                className="rounded-rsm border border-line bg-surface px-3 py-1.5 text-micro font-medium text-ink-2 hover:text-ink disabled:opacity-40"
              >
                Previous
              </button>
              <span className="text-micro text-ink-3">Page {page}</span>
              <button
                type="button"
                disabled={rows.length < 50}
                onClick={() => setPage((p) => p + 1)}
                className="rounded-rsm border border-line bg-surface px-3 py-1.5 text-micro font-medium text-ink-2 hover:text-ink disabled:opacity-40"
              >
                Next
              </button>
            </div>
          </div>
        </>
      )}
    </>
  );
}
