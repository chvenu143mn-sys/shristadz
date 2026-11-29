"use client";

import { useCallback, useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { PageHeader } from "@/components/admin/PageHeader";
import { PriorityBadge } from "@/components/admin/PriorityBadge";
import { StatusBadge } from "@/components/admin/StatusBadge";
import { DataTable, type Column } from "@/components/admin/DataTable";
import { Badge } from "@/lib/ui/Badge";
import { Button } from "@/lib/ui/Button";
import { cn } from "@/utils/cn";
import { adminGet } from "@/lib/admin-fetch";
import { reportAdminError } from "@/lib/admin-telemetry";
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

export default function ReportsPage() {
  const router = useRouter();
  const [filter, setFilter] = useState<Filter>("all");
  const [search, setSearch] = useState("");
  const [page, setPage] = useState(1);
  const [pageSize, setPageSize] = useState(20);
  const [sortBy, setSortBy] = useState<"date" | "reason" | "status">("date");
  const [sortDir, setSortDir] = useState<"asc" | "desc">("desc");

  const [rows, setRows] = useState<ReportRow[]>([]);
  const [total, setTotal] = useState(0);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState(false);

  const params = {
    status: filter !== "all" ? filter : "",
    search,
    page: page.toString(),
    limit: pageSize.toString(),
    sort: sortBy,
    dir: sortDir,
  };
  const paramsKey = JSON.stringify(
    Object.entries(params).sort(([a], [b]) => a.localeCompare(b)).map(([k, v]) => [k, String(v)])
  );

  const refetch = useCallback(async () => {
    try {
      const search = new URLSearchParams(JSON.parse(paramsKey) as Array<[string, string]>).toString();
      const data = await adminGet<{ reports?: ReportRow[]; total?: number }>(`/api/reports?${search}`);
      setRows(data.reports ?? []);
      setTotal(data.total ?? 0);
      setLoadError(false);
    } catch (err) {
      reportAdminError(err, "reports");
      setLoadError(true);
    } finally {
      setLoading(false);
    }
  }, [paramsKey]);

  useEffect(() => {
    const timer = setTimeout(() => void refetch(), 0);
    return () => clearTimeout(timer);
  }, [refetch]);

  const updateStatus = (id: string, status: string) =>
    fetch("/api/reports", {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ id, status }),
    })
      .then((res) => {
        if (!res.ok) throw new Error(String(res.status));
        return refetch();
      })
      .catch((err) => reportAdminError(err, "reports"));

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
    setPage(1);
  };

  return (
    <div>
      <PageHeader title="Reports" description="Manage and moderate user reports" />

      <div className="flex flex-col gap-4">
        <div className="flex flex-wrap items-center gap-3">
          <div className="relative">
            <Search className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-ink-3" />
            <input
              type="text"
              placeholder="Search reports..."
              value={search}
              onChange={handleSearch}
              className="w-64 pl-10 pr-8 py-2 rounded-rsm border border-line bg-surface text-ink placeholder:text-ink-3 focus:border-accent focus:outline-none focus:ring-1 focus:ring-accent text-label"
            />
          </div>
          <select
            value={filter}
            onChange={(e) => handleFilterChange(e.target.value as Filter)}
            className="px-3 py-2 rounded-rsm border border-line bg-surface text-ink text-label"
          >
            {FILTERS.map((f) => (
              <option key={f} value={f}>{f.charAt(0).toUpperCase() + f.slice(1).replace("_", " ")}</option>
            ))}
          </select>
        </div>

        <div className="flex-1 overflow-x-auto rounded-rmd border border-line bg-surface">
          {loading && rows.length === 0 ? (
            <div className="py-12 text-center text-ink-3">
              <Loader2 className="animate-spin h-8 w-8 border-4 border-accent border-t-transparent rounded-full mx-auto mb-4" />
              <p>Loading reports...</p>
            </div>
          ) : (
            <>
              <table className="w-full text-label">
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
                        scope="col"
                        aria-sort={
                          sortable
                            ? sortBy === col.key
                              ? sortDir === "asc"
                                ? "ascending"
                                : "descending"
                              : "none"
                            : undefined
                        }
                        className="text-left px-4 py-3 text-micro font-semibold text-ink-3"
                        style={{ width: col.width }}
                      >
                        {sortable ? (
                          <button
                            type="button"
                            className="flex items-center gap-1 select-none"
                            onClick={() => handleSort(col.key as "date" | "reason" | "status")}
                          >
                            {col.label}
                            <svg
                              width={12}
                              height={12}
                              viewBox="0 0 24 24"
                              fill="none"
                              stroke="currentColor"
                              strokeWidth={2}
                              aria-hidden
                              className={cn(
                                "ml-1",
                                sortBy === col.key ? (sortDir === "asc" ? "rotate-180" : "") : ""
                              )}
                            >
                              <path d="M7 16l5-5 5 5" stroke="currentColor" strokeWidth={2} strokeLinecap="round" strokeLinejoin="round" />
                            </svg>
                          </button>
                        ) : (
                          <div className="flex items-center gap-1">{col.label}</div>
                        )}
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
                      tabIndex={0}
                      aria-label={`Open report from ${row.reporter}`}
                      onKeyDown={(e) => {
                        if (e.key === "Enter" || e.key === " ") {
                          e.preventDefault();
                          router.push(`/reports/${row.id}`);
                        }
                      }}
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
                      <td className="px-4 py-3 text-ink-2 text-label">{REASON_LABELS[row.reason] || row.reason}</td>
                      <td className="px-4 py-3"><StatusBadge status={row.status} /></td>
                      <td className="px-4 py-3 text-label text-ink-3">{row.date}</td>
                      <td className="px-4 py-3">
                        <div className="flex gap-1.5" onClick={(e) => e.stopPropagation()}>
                          {row.status === "open" ? (
                            <>
                              <Button
                                size="sm"
                                variant="primary"
                                onClick={() => updateStatus(row.id, "resolved")}
                              >
                                Resolve
                              </Button>
                              <Button
                                size="sm"
                                variant="ghost"
                                onClick={() => updateStatus(row.id, "dismissed")}
                              >
                                Dismiss
                              </Button>
                            </>
                          ) : (
                            <span className="text-micro text-ink-3"> - </span>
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
                      <p className="text-label text-ink-3 mt-1">Check your connection and try again</p>
                      <Button size="sm" variant="secondary" className="mt-3" onClick={() => void refetch()}>
                        Retry
                      </Button>
                    </>
                  ) : (
                    <>
                      <p className="font-medium">No reports found</p>
                      <p className="text-label text-ink-3 mt-1">Try adjusting your filters</p>
                    </>
                  )}
                </div>
              )}
            </>
          )}
        </div>

        <div className="flex items-center justify-between pt-4 border-t border-line">
          <p className="text-label text-ink-3">Showing {rows.length} of {total} reports</p>
          <div className="flex items-center gap-2">
            <Button
              size="sm"
              variant="ghost"
              onClick={() => setPage((p) => Math.max(1, p - 1))}
              disabled={page === 1}
            >
              Previous
            </Button>
            <span className="text-label text-ink-3 px-2">Page {page} of {Math.ceil(total / pageSize)}</span>
            <Button
              size="sm"
              variant="ghost"
              onClick={() => setPage((p) => p + 1)}
              disabled={page * pageSize >= total}
            >
              Next
            </Button>
          </div>
        </div>
      </div>
    </div>
  );
}