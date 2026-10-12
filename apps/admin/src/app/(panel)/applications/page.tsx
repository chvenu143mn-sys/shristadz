"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import { PageHeader } from "@/components/admin/PageHeader";
import { DataTable, type Column } from "@/components/admin/DataTable";
import { StatusBadge } from "@/components/admin/StatusBadge";
import { Button } from "@/components/ui/Button";
import { Sheet } from "@/components/ui/Sheet";
import { FileCheck2, Search } from "lucide-react";
import { cn } from "@/utils/cn";

const kindFilters = ["all", "brand", "creator"] as const;
const statusFilters = ["all", "pending", "review", "approved", "rejected"] as const;

const STATUS_LABELS: Record<string, string> = { REVIEW: "in review" };

function statusLabel(status: string): string {
  return STATUS_LABELS[status] ?? status.toLowerCase();
}

type Applicant = {
  id: string;
  username: string;
  email: string | null;
  role: string | null;
  isAdmin: boolean;
};

type ApplicationRow = {
  kind: "brand" | "creator";
  id: string;
  userId: string;
  status: string;
  rejectionReason: string | null;
  createdAt: string;
  payload: Record<string, string | null>;
  applicant: Applicant;
};

const REVIEWABLE = new Set(["PENDING", "REVIEW"]);

const rowKey = (a: ApplicationRow) => `${a.kind}:${a.id}`;

export default function ApplicationsPage() {
  const [rows, setRows] = useState<ApplicationRow[]>([]);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [kind, setKind] = useState<(typeof kindFilters)[number]>("all");
  const [status, setStatus] = useState<(typeof statusFilters)[number]>("all");
  const [query, setQuery] = useState("");
  const [sheetKey, setSheetKey] = useState<string | null>(null);
  const [feedback, setFeedback] = useState("");
  const [busyKey, setBusyKey] = useState<string | null>(null);
  const [actionError, setActionError] = useState<string | null>(null);

  const load = useCallback(async () => {
    setLoading(true);
    setLoadError(null);
    try {
      const params = new URLSearchParams();
      if (kind !== "all") params.set("kind", kind);
      if (status !== "all") params.set("status", status.toUpperCase());
      const res = await fetch(`/api/applications?${params}`, { cache: "no-store" });
      if (!res.ok) throw new Error(String(res.status));
      const data = await res.json();
      setRows(data.applications ?? []);
    } catch (err) {
      console.error(err);
      setLoadError("Failed to load applications. Check your connection and try again.");
    } finally {
      setLoading(false);
    }
  }, [kind, status]);

  useEffect(() => {
    const t = setTimeout(load, 250);
    return () => clearTimeout(t);
  }, [load]);

  const review = useCallback(
    async (row: ApplicationRow, decision: "APPROVE" | "REJECT") => {
      if (busyKey) return;
      setBusyKey(rowKey(row));
      setActionError(null);
      try {
        const res = await fetch(`/api/applications/${row.kind}/${row.id}`, {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ decision, feedback: feedback || null }),
        });
        if (res.status === 409) {
          const body = await res.json().catch(() => ({}));
          setActionError(
            typeof body?.error === "string" && body.error
              ? body.error
              : "This application is no longer pending."
          );
          setSheetKey(null);
          setFeedback("");
          await load();
          return;
        }
        if (!res.ok) {
          const body = await res.json().catch(() => ({}));
          setActionError(`Action failed (${res.status}): ${body?.error ?? "unknown error"}`);
          return;
        }
        setSheetKey(null);
        setFeedback("");
        await load();
      } catch (err) {
        console.error(err);
        setActionError("Action failed. Check your connection and try again.");
      } finally {
        setBusyKey(null);
      }
    },
    [busyKey, feedback, load]
  );

  const sheetRow = useMemo(
    () => rows.find((r) => rowKey(r) === sheetKey) ?? null,
    [rows, sheetKey]
  );

  const visibleRows = query
    ? rows.filter((r) => {
        const q = query.toLowerCase();
        return (
          r.applicant.username.toLowerCase().includes(q) ||
          (r.applicant.email ?? "").toLowerCase().includes(q) ||
          String(r.payload.brandName ?? r.payload.displayName ?? "").toLowerCase().includes(q)
        );
      })
    : rows;

  const columns: Column<ApplicationRow>[] = [
    {
      key: "applicant",
      header: "Applicant",
      width: 260,
      render: (a) => (
        <div className="min-w-0">
          <p className="truncate font-medium text-ink">{a.applicant.username}</p>
          <p className="truncate text-micro text-ink-3">{a.applicant.email ?? "—"}</p>
        </div>
      ),
    },
    {
      key: "kind",
      header: "Kind",
      width: 90,
      render: (a) => <span className="text-ink-2">{a.kind === "brand" ? "Brand" : "Creator"}</span>,
    },
    {
      key: "payload",
      header: "Application",
      width: 200,
      render: (a) => (
        <span className="truncate text-ink">
          {String(a.payload.brandName ?? a.payload.displayName ?? "—")}
        </span>
      ),
    },
    {
      key: "createdAt",
      header: "Submitted",
      width: 120,
      render: (a) => <span className="text-ink-2">{new Date(a.createdAt).toLocaleDateString("en-IN")}</span>,
    },
    {
      key: "status",
      header: "Status",
      width: 120,
      render: (a) => <StatusBadge status={statusLabel(a.status)} />,
    },
  ];

  return (
    <>
      <PageHeader title="Applications" description={`${visibleRows.length} applications in view`}>
        <Button variant="secondary" size="sm" onClick={() => void load()}>
          Refresh
        </Button>
      </PageHeader>
      {actionError && (
        <p role="alert" className="mb-3 rounded-rsm border border-like/30 bg-like/10 px-3 py-2 text-label text-error">
          {actionError}
        </p>
      )}
      {loadError && (
        <div className="mb-3 rounded-rsm border border-like/30 bg-like/10 px-3 py-3 text-label text-error">
          <p>{loadError}</p>
          <Button variant="secondary" size="sm" className="mt-2" onClick={() => void load()}>
            Retry
          </Button>
        </div>
      )}
      <div className="flex flex-wrap items-center gap-3 pb-4">
        <div className="relative w-full max-w-xs">
          <Search size={15} className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-ink-3" />
          <input
            type="search"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Search applicant or brand"
            className="h-9 w-full rounded-rsm border border-line bg-surface pl-9 pr-3 text-label text-ink placeholder:text-ink-3 focus:border-accent focus:outline-none"
          />
        </div>
        <div className="flex gap-1.5">
          {kindFilters.map((f) => (
            <button
              key={f}
              type="button"
              onClick={() => setKind(f)}
              className={cn(
                "rounded-full border px-3 py-1.5 text-micro font-medium transition-colors duration-state ease-calm",
                kind === f ? "border-accent bg-accent-soft text-accent" : "border-line bg-surface text-ink-2 hover:text-ink"
              )}
            >
              {f}
            </button>
          ))}
        </div>
        <div className="flex gap-1.5">
          {statusFilters.map((f) => (
            <button
              key={f}
              type="button"
              onClick={() => setStatus(f)}
              className={cn(
                "rounded-full border px-3 py-1.5 text-micro font-medium transition-colors duration-state ease-calm",
                status === f ? "border-accent bg-accent-soft text-accent" : "border-line bg-surface text-ink-2 hover:text-ink"
              )}
            >
              {f}
            </button>
          ))}
        </div>
      </div>
      {loading && rows.length === 0 && !loadError ? (
        <p className="py-12 text-center text-micro text-ink-3">Loading applications...</p>
      ) : visibleRows.length === 0 && !loadError ? (
        <div className="flex flex-col items-center gap-3 py-16 text-center">
          <FileCheck2 size={28} strokeWidth={1.75} className="text-ink-3" aria-hidden />
          <p className="text-body text-ink">No applications yet</p>
          <p className="max-w-sm text-micro text-ink-3">
            Brand and creator applications land here for review. Approve or reject them from the row detail.
          </p>
        </div>
      ) : (
        <>
          <DataTable
            columns={columns}
            rows={visibleRows}
            rowKey={rowKey}
            onRowClick={(a) => {
              setSheetKey(rowKey(a));
              setFeedback("");
              setActionError(null);
            }}
          />
          <p className="pt-3 text-micro text-ink-3">
            Showing {visibleRows.length} of {rows.length} applications
          </p>
        </>
      )}

      <Sheet open={sheetRow !== null} onOpenChange={(open) => { if (!open) { setSheetKey(null); setFeedback(""); } }}>
        {sheetRow && (
          <div className="p-6">
            <h2 className="text-headline text-ink">
              {String(sheetRow.payload.brandName ?? sheetRow.payload.displayName ?? "Application")}
            </h2>
            <dl className="mt-4 space-y-2 text-label">
              <div className="flex justify-between gap-4">
                <dt className="text-ink-3">Applicant</dt>
                <dd className="text-ink">{sheetRow.applicant.username}</dd>
              </div>
              <div className="flex justify-between gap-4">
                <dt className="text-ink-3">Email</dt>
                <dd className="text-ink">{sheetRow.applicant.email ?? "—"}</dd>
              </div>
              <div className="flex justify-between gap-4">
                <dt className="text-ink-3">Kind</dt>
                <dd className="text-ink">{sheetRow.kind === "brand" ? "Brand" : "Creator"}</dd>
              </div>
              <div className="flex justify-between gap-4">
                <dt className="text-ink-3">Status</dt>
                <dd><StatusBadge status={statusLabel(sheetRow.status)} /></dd>
              </div>
              <div className="flex justify-between gap-4">
                <dt className="text-ink-3">Submitted</dt>
                <dd className="text-ink">{new Date(sheetRow.createdAt).toLocaleDateString("en-IN")}</dd>
              </div>
              {sheetRow.rejectionReason && (
                <div className="flex justify-between gap-4">
                  <dt className="text-ink-3">Rejection reason</dt>
                  <dd className="text-ink">{sheetRow.rejectionReason}</dd>
                </div>
              )}
            </dl>
            <dl className="mt-5 space-y-2 text-label">
              {Object.entries(sheetRow.payload).map(([key, value]) => (
                <div key={key} className="flex justify-between gap-4">
                  <dt className="text-ink-3">{key}</dt>
                  <dd className="max-w-[60%] break-words text-right text-ink">{value ?? "—"}</dd>
                </div>
              ))}
            </dl>
            <label className="mt-5 block">
              <span className="text-micro text-ink-3">Feedback to applicant (required to reject)</span>
              <textarea
                value={feedback}
                onChange={(e) => setFeedback(e.target.value)}
                rows={3}
                disabled={busyKey !== null}
                placeholder="Reason shown to the applicant and sent by email"
                className="mt-1 w-full rounded-rsm border border-line bg-surface px-3 py-2 text-label text-ink placeholder:text-ink-3 focus:border-accent focus:outline-none disabled:opacity-60"
              />
            </label>
            <div className="mt-5 flex flex-wrap justify-end gap-2">
              <Button
                variant="ghost"
                size="sm"
                onClick={() => { setSheetKey(null); setFeedback(""); }}
              >
                Cancel
              </Button>
              <Button
                variant="secondary"
                size="sm"
                className="text-error hover:text-error"
                disabled={
                  busyKey !== null ||
                  !REVIEWABLE.has(sheetRow.status) ||
                  !feedback.trim()
                }
                onClick={() => void review(sheetRow, "REJECT")}
              >
                {busyKey === rowKey(sheetRow) ? "Working..." : "Reject"}
              </Button>
              <Button
                variant="primary"
                size="sm"
                disabled={busyKey !== null || !REVIEWABLE.has(sheetRow.status)}
                onClick={() => void review(sheetRow, "APPROVE")}
              >
                {busyKey === rowKey(sheetRow) ? "Working..." : "Approve"}
              </Button>
            </div>
          </div>
        )}
      </Sheet>
    </>
  );
}
