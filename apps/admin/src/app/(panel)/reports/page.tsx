"use client";

import { useCallback, useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { PageHeader } from "@/components/admin/PageHeader";
import { PriorityBadge } from "@/components/admin/PriorityBadge";
import { DataTable, type Column } from "@/components/admin/DataTable";
import { Badge } from "@/components/ui/Badge";
import { Button } from "@/components/ui/Button";
import { cn } from "@/utils/cn";
import { Search, Filter, ChevronDown, MoreHorizontal, Eye, CheckCircle2, XCircle, AlertTriangle, Loader2 } from "lucide-react";

const FILTERS = ["all", "open", "in_review", "resolved", "dismissed", "escalated"] as const;
type Filter = (typeof FILTERS)[number];

const STATUS_LABELS: Record<string, string> = {
  open: "Open",
  in_review: "In Review",
  resolved: "Resolved",
  dismissed: "Dismissed",
  escalated: "Escalated",
};

const REASON_LABELS: Record<string, string> = {
  spam: "Spam",
  inappropriate: "Inappropriate Content",
  harassment: "Harassment / Bullying",
  hate_speech: "Hate Speech",
  violence: "Violence / Dangerous Content",
  sexual: "Sexual Content",
  misinformation: "Misinformation",
  scam: "Scam / Fraud",
  copyright: "Copyright Violation",
  impersonation: "Impersonation",
  self_harm: "Self-Harm / Suicide",
  illegal: "Illegal Activities",
  other: "Other",
};

type ReportRow = {
  id: string;
  reporter: string;
  target: string;
  targetType: "video" | "comment" | "product" | "profile" | "creator" | "message" | "account";
  priority?: boolean;
  reason: string;
  status: keyof typeof STATUS_LABELS;
  date: string;
};

const STATUS_COLORS: Record<string, string> = {
  open: "bg-amber-500/20 text-amber-400",
  in_review: "bg-blue-500/20 text-blue-400",
  resolved: "bg-emerald-500/20 text-emerald-400",
  dismissed: "bg-slate-500/20 text-slate-400",
  escalated: "bg-red-500/20 text-red-400",
};

function StatusBadge({ status }: { status: string }) {
  const color = STATUS_COLORS[status] || "bg-slate-500/20 text-slate-400";
  return <span className={cn("inline-flex items-center px-2 py-0.5 rounded-full text-xs font-medium", color)}>{STATUS_LABELS[status] || status}</span>;
}

export default function ReportsPage() {
  const router = useRouter();
  const [rows, setRows] = useState<ReportRow[]>([]);
  const [total, setTotal] = useState(0);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState(false);
  const [filter, setFilter] = useState<Filter>("all");
  const [search, setSearch] = useState("");
  const [page, setPage] = useState(1);
  const [pageSize, setPageSize] = useState(20);
  const [sortBy, setSortBy] = useState<"date" | "reason" | "status">("date");
  const [sortDir, setSortDir] = useState<"asc" | "desc">("desc");

  const load = useCallback(() => {
    const params = new URLSearchParams({
      status: filter !== "all" ? filter : "",
      search,
      page: page.toString(),
      limit: pageSize.toString(),
    });
    fetch(`/api/reports?${params.toString()}`)
      .then(async (res) => {
        if (!res.ok) throw new Error("Failed to fetch reports");
        const data = await res.json();
        setRows(data.reports || []);
        setTotal(data.total || 0);
        setLoadError(false);
      })
      .catch((err) => {
        console.error(err);
        setLoadError(true);
      })
      .finally(() => setLoading(false));
  }, [filter, search, page, pageSize]);

  useEffect(() => {
    load();
  }, [load]);

  const updateStatus = useCallback(async (id: string, status: string) => {
    try {
      const res = await fetch("/api/reports", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ id, status }),
      });
      if (res.ok) {
        load();
      }
    } catch (err) {
      console.error(err);
    }
  }, [load]);

  const handleSearch = (e: React.ChangeEvent<HTMLInputElement>) => {
    setSearch(e.target.value);
    setPage(1);
  };

  const handleFilterChange = (f: Filter) => {
    setFilter(f);
    setPage(1);
  };

  const handleSort = (key: "date" | "reason" | "status") => {
    if (sortBy === key) {
      setSortDir((d) => (d === "asc" ? "desc" : "asc"));
    } else {
      setSortBy(key);
      setSortDir("desc");
    }
  };

  return (
    <div className="p-6">
      <div className="flex items-center justify-between mb-6">
        <div>
          <h1 className="text-2xl font-bold text-ink">Reports</h1>
          <p className="text-ink-3 mt-1">Manage and moderate user reports</p>
        </div>
      </div>

      <div className="flex flex-col gap-4">
        <div className="flex flex-wrap items-center gap-3">
          <div className="relative">
            <Search className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-ink-3" />
            <input
              type="text"
              placeholder="Search reports..."
              value={search}
              onChange={handleSearch}
              className="w-64 pl-10 pr-8 py-2 rounded-lg border border-line bg-surface bg-white/5 text-ink placeholder:text-ink-3 focus:border-accent focus:outline-none focus:ring-1 focus:ring-accent text-sm"
            />
          </div>
          <select
            value={filter}
            onChange={(e) => handleFilterChange(e.target.value as Filter)}
            className="px-3 py-2 rounded-lg border border-line bg-surface text-ink text-sm"
          >
            {FILTERS.map((f) => (
              <option key={f} value={f}>{f.charAt(0).toUpperCase() + f.slice(1).replace("_", " ")}</option>
            ))}
          </select>
        </div>

        <div className="flex-1 overflow-x-auto rounded-xl border border-line bg-surface">
          {loading && rows.length === 0 ? (
            <div className="py-12 text-center text-ink-3">
              <Loader2 className="animate-spin h-8 w-8 border-4 border-accent border-t-transparent rounded-full mx-auto mb-4" />
              <p>Loading reports...</p>
            </div>
          ) : (
            <>
              <table className="w-full text-sm">
                <thead>
                  <tr className="border-b border-line">
                    {[
                      { key: "reporter", label: "Reporter", width: 150 },
                      { key: "reported", label: "Reported", width: 260 },
                      { key: "reason", label: "Reason", width: 200 },
                      { key: "status", label: "Status", width: 130 },
                      { key: "date", label: "Date", width: 130 },
                      { key: "actions", label: "", width: 180 },
                    ].map((col) => {
                      const sortable = col.key === "date" || col.key === "reason" || col.key === "status";
                      return (
                      <th
                        key={col.key}
                        className={cn(
                          "text-left px-4 py-3 text-micro font-semibold text-ink-3 uppercase tracking-wider",
                          sortable && "cursor-pointer select-none"
                        )}
                        style={{ width: col.width }}
                        onClick={() => sortable && handleSort(col.key as "date" | "reason" | "status")}
                      >
                        <div className="flex items-center gap-1">
                          {col.label}
                          {sortable && (
                            <svg
                              width={12}
                              height={12}
                              viewBox="0 0 24 24"
                              fill="none"
                              stroke="currentColor"
                              strokeWidth={2}
                              className={cn(
                                "ml-1",
                                sortBy === col.key ? (sortDir === "asc" ? "rotate-180" : "") : ""
                              )}
                            >
                              <path d="M7 16l5-5 5 5" stroke="currentColor" strokeWidth={2} strokeLinecap="round" strokeLinejoin="round" />
                            </svg>
                          )}
                        </div>
                      </th>
                      );
                    })}
                  </tr>
                </thead>
                <tbody>
                  {rows.map((row) => (
                    <tr
                      key={row.id}
                      className="border-t border-line hover:bg-white/2 transition-colors cursor-pointer"
                      onClick={() => router.push(`/reports/${row.id}`)}
                    >
                      <td className="px-4 py-3 font-medium text-ink">{row.reporter}</td>
                      <td className="px-4 py-3">
                        <div className="flex max-w-[240px] items-center gap-2">
                          <div className="truncate text-ink">{row.target}</div>
                          {row.priority && <PriorityBadge />}
                        </div>
                        <Badge variant="muted" className="mt-1 text-xs">{row.targetType}</Badge>
                      </td>
                      <td className="px-4 py-3 text-ink-2 text-sm">{REASON_LABELS[row.reason] || row.reason}</td>
                      <td className="px-4 py-3"><StatusBadge status={row.status} /></td>
                      <td className="px-4 py-3 text-ink-3 text-sm">{row.date}</td>
                      <td className="px-4 py-3">
                        <div className="flex gap-1.5" onClick={(e) => e.stopPropagation()}>
                          {row.status === "open" ? (
                            <>
                              <button
                                onClick={() => updateStatus(row.id, "resolved")}
                                className="btn-sm btn-primary px-3 py-1.5 text-sm"
                              >
                                Resolve
                              </button>
                              <button
                                onClick={() => updateStatus(row.id, "dismissed")}
                                className="btn-sm btn-ghost px-3 py-1.5 text-sm"
                              >
                                Dismiss
                              </button>
                            </>
                          ) : (
                            <span className="text-micro text-ink-3">—</span>
                          )}
                        </div>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
              {rows.length === 0 && (
                <div className="py-12 text-center text-ink-3">
                  {loadError ? (
                    <>
                      <p className="font-medium">Couldn&apos;t load reports</p>
                      <p className="text-ink-3 text-sm mt-1">Something went wrong — try refreshing the page</p>
                    </>
                  ) : (
                    <>
                      <p className="font-medium">No reports found</p>
                      <p className="text-ink-3 text-sm mt-1">Try adjusting your filters</p>
                    </>
                  )}
                </div>
              )}
            </>
          )}
        </div>

        <div className="flex items-center justify-between pt-4 border-t border-line">
          <p className="text-sm text-ink-3">Showing {rows.length} of {total} reports</p>
          <div className="flex items-center gap-2">
            <button
              onClick={() => setPage((p) => Math.max(1, p - 1))}
              disabled={page === 1}
              className="btn-sm btn-ghost px-3 py-1.5 text-sm"
            >
              Previous
            </button>
            <span className="text-sm text-ink-3 px-2">Page {page} of {Math.ceil(total / pageSize)}</span>
            <button
              onClick={() => setPage((p) => p + 1)}
              disabled={page * pageSize >= total}
              className="btn-sm btn-ghost px-3 py-1.5 text-sm"
            >
              Next
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}