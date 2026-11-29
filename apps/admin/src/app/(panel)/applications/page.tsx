"use client";

import { SkeletonRows } from "@/components/admin/Skeleton";
import { useCallback, useEffect, useMemo, useState } from "react";
import { PageHeader } from "@/components/admin/PageHeader";
import { DataTable, type Column } from "@/components/admin/DataTable";
import { StatusBadge } from "@/components/admin/StatusBadge";
import { Button } from "@/lib/ui/Button";
import { Sheet } from "@/lib/ui/Sheet";
import { FileCheck2, Search } from "lucide-react";
import { cn } from "@/utils/cn";
import { groupApplicationPayload, type ApplicationFieldGroup } from "@/lib/application-fields";
import { adminGet } from "@/lib/admin-fetch";
import { AdminLoadError } from "@/components/admin/AdminLoadError";
import { reportAdminError } from "@/lib/admin-telemetry";

const kindFilters = ["all", "brand", "creator", "elite"] as const;
const statusFilters = ["all", "pending", "review", "approved", "rejected", "requested"] as const;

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
  kind: "brand" | "creator" | "elite";
  id: string;
  userId: string;
  status: string;
  rejectionReason: string | null;
  createdAt: string;
  payload: Record<string, string | null>;
  applicant: Applicant;
};

// Elite grants are approved with a chosen length (1-3660 days). Presets are
// month-lengths; the numeric field handles anything between.
const DURATION_PRESETS = [
  { label: "1 month", days: 30 },
  { label: "3 months", days: 90 },
  { label: "6 months", days: 180 },
  { label: "9 months", days: 270 },
  { label: "12 months", days: 365 },
] as const;

// Brand/creator rows are PENDING or in REVIEW; an EliteGrant is REQUESTED until
// an admin decides. Offsets (OFFERED/ACTIVE/REJECTED/…) are no longer actionable.
const REVIEWABLE = new Set(["PENDING", "REVIEW", "REQUESTED"]);

const KIND_LABEL: Record<ApplicationRow["kind"], string> = {
  brand: "Brand",
  creator: "Creator",
  elite: "Elite",
};

const rowKey = (a: ApplicationRow) => `${a.kind}:${a.id}`;

export default function ApplicationsPage() {
  const [rows, setRows] = useState<ApplicationRow[]>([]);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [kind, setKind] = useState<(typeof kindFilters)[number]>("all");
  const [status, setStatus] = useState<(typeof statusFilters)[number]>("all");
  const [query, setQuery] = useState("");
  const [page, setPage] = useState(1);
  const [total, setTotal] = useState(0);
  const [sheetKey, setSheetKey] = useState<string | null>(null);
  const [feedback, setFeedback] = useState("");
  const [durationDays, setDurationDays] = useState<number>(30);
  const [sheetOpenedAt, setSheetOpenedAt] = useState<number>(0);
  const [busyKey, setBusyKey] = useState<string | null>(null);
  const [actionError, setActionError] = useState<string | null>(null);

  const load = useCallback(async () => {
    setLoading(true);
    setLoadError(null);
    try {
      const params = new URLSearchParams();
      if (kind !== "all") params.set("kind", kind);
      if (status !== "all") params.set("status", status.toUpperCase());
      if (query.trim()) params.set("q", query.trim());
      params.set("page", String(page));
      params.set("limit", "50");
      const data = await adminGet<{ applications?: ApplicationRow[]; total?: number }>(`/api/applications?${params}`);
      setRows(data.applications ?? []);
      setTotal(data.total ?? data.applications?.length ?? 0);
    } catch (err) {
      reportAdminError(err, "applications");
      setLoadError("Failed to load applications. Check your connection and try again.");
    } finally {
      setLoading(false);
    }
  }, [kind, status, query, page]);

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
        await adminGet<{ ok?: boolean }>(`/api/applications/${row.kind}/${row.id}`, {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            decision,
            feedback: feedback || null,
            // Only an Elite approval needs a length; rejecting never does.
            ...(row.kind === "elite" && decision === "APPROVE" ? { durationDays } : {}),
          }),
        });
        setSheetKey(null);
        setFeedback("");
        await load();
      } catch (err) {
        const e = err as Error & { status?: number; body?: Record<string, unknown> };
        if (e.status === 409) {
          setActionError(
            typeof e.body?.error === "string" && e.body.error
              ? e.body.error
              : "This application is no longer pending."
          );
          setSheetKey(null);
          setFeedback("");
          await load();
          return;
        }
        if (typeof e.status === "number") {
          setActionError(
            `Action failed (${e.status}): ${typeof e.body?.error === "string" && e.body.error ? e.body.error : "unknown error"}`
          );
        } else {
          reportAdminError(err, "applications");
          setActionError("Action failed. Check your connection and try again.");
        }
      } finally {
        setBusyKey(null);
      }
    },
    [busyKey, feedback, durationDays, load]
  );

  const sheetRow = useMemo(
    () => rows.find((r) => rowKey(r) === sheetKey) ?? null,
    [rows, sheetKey]
  );

  const durationValid =
    Number.isFinite(durationDays) && durationDays >= 1 && durationDays <= 3660;

  // The clock is read once in the row-click handler, never during render: the
  // preview below is then pure arithmetic on that instant and on durationDays.
  const durationEndsOn = sheetOpenedAt
    ? new Date(
        sheetOpenedAt + (Number.isFinite(durationDays) ? durationDays : 0) * 86_400_000
      )
    : null;

  // Search/filter/pagination now run server-side (see /api/applications);
  // rows is already the filtered, paged page.
  const visibleRows = rows;

  const columns: Column<ApplicationRow>[] = [
    {
      key: "applicant",
      header: "Applicant",
      width: 260,
      render: (a) => (
        <div className="min-w-0">
          <p className="truncate font-medium text-ink">{a.applicant.username}</p>
          <p className="truncate text-micro text-ink-3">{a.applicant.email ?? " - "}</p>
        </div>
      ),
    },
    {
      key: "kind",
      header: "Kind",
      width: 90,
      render: (a) => <span className="text-ink-2">{KIND_LABEL[a.kind]}</span>,
    },
    {
      key: "payload",
      header: "Application",
      width: 200,
      render: (a) => (
        <span className="truncate text-ink">
          {String(a.payload.brandName ?? a.payload.displayName ?? a.payload.note ?? " - ")}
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
            onChange={(e) => { setQuery(e.target.value); setPage(1); }}
            placeholder="Search applicant, brand or note"
            className="h-9 w-full rounded-rsm border border-line bg-surface pl-9 pr-3 text-label text-ink placeholder:text-ink-3 focus:border-accent focus:outline-none"
          />
        </div>
        <div className="flex gap-1.5">
          {kindFilters.map((f) => (
            <button
              key={f}
              type="button"
              onClick={() => { setKind(f); setPage(1); }}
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
              onClick={() => { setStatus(f); setPage(1); }}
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
      {loadError ? (
        <AdminLoadError title="Couldn't load applications" description={loadError} onRetry={() => void load()} />
      ) : loading && rows.length === 0 && !loadError ? (
        <SkeletonRows label="Loading applications..." />
      ) : visibleRows.length === 0 && !loadError ? (
        <div className="flex flex-col items-center gap-3 py-16 text-center">
          <FileCheck2 size={28} strokeWidth={1.75} className="text-ink-3" aria-hidden />
          <p className="text-body text-ink">No applications yet</p>
          <p className="max-w-sm text-micro text-ink-3">
            {kind === "elite"
              ? "Elite requests land here. Approving one grants a period you choose  -  no charge is made."
              : kind === "all"
                ? "Brand and creator applications, plus Elite requests, land here for review. Approve or reject them from the row detail."
                : `${kind === "brand" ? "Brand" : "Creator"} applications land here for review. Approve or reject them from the row detail.`}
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
              setSheetOpenedAt(Date.now());
              setFeedback("");
              setActionError(null);
            }}
          />
          <div className="flex items-center justify-between pt-3">
            <p className="text-micro text-ink-3">
              Showing {visibleRows.length} of {total} applications
            </p>
            <div className="flex items-center gap-2">
              <Button variant="secondary" size="sm" disabled={page <= 1} onClick={() => setPage((p) => Math.max(1, p - 1))}>
                Previous
              </Button>
              <span className="text-micro text-ink-3">Page {page}</span>
              <Button variant="secondary" size="sm" disabled={page * 50 >= total} onClick={() => setPage((p) => p + 1)}>
                Next
              </Button>
            </div>
          </div>
        </>
      )}

      <Sheet open={sheetRow !== null} onOpenChange={(open) => { if (!open) { setSheetKey(null); setFeedback(""); } }}>
        {sheetRow && (
          <div className="p-6">
            <h2 className="text-headline text-ink">
              {sheetRow.kind === "elite"
                ? "Elite request"
                : String(
                    sheetRow.payload.brandName ?? sheetRow.payload.displayName ?? "Application"
                  )}
            </h2>
            <dl className="mt-4 space-y-2 text-label">
              <div className="flex justify-between gap-4">
                <dt className="text-ink-3">Applicant</dt>
                <dd className="text-ink">{sheetRow.applicant.username}</dd>
              </div>
              <div className="flex justify-between gap-4">
                <dt className="text-ink-3">Email</dt>
                <dd className="text-ink">{sheetRow.applicant.email ?? " - "}</dd>
              </div>
              <div className="flex justify-between gap-4">
                <dt className="text-ink-3">Kind</dt>
                <dd className="text-ink">{KIND_LABEL[sheetRow.kind]}</dd>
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
            {(() => {
              const groups: ApplicationFieldGroup[] = groupApplicationPayload(
                sheetRow.payload,
                sheetRow.kind === "brand" ? "brand" : "creator"
              );
              return groups.map((group) => (
                <div key={group.label} className="mt-5">
                  <h3 className="text-micro font-semibold uppercase tracking-wide text-ink-3">
                    {group.label}
                  </h3>
                  <dl className="mt-2 space-y-2 text-label">
                    {group.fields.map((field) => (
                      <div key={field.key} className="flex justify-between gap-4">
                        <dt className="text-ink-3">{field.label}</dt>
                        <dd className="max-w-[60%] break-words text-right text-ink">
                          {field.value || " - "}
                        </dd>
                      </div>
                    ))}
                  </dl>
                </div>
              ));
            })()}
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
            {sheetRow.kind === "elite" && REVIEWABLE.has(sheetRow.status) && (
              <div className="mt-5 rounded-rsm border border-line bg-surface p-3">
                <div className="flex items-center justify-between gap-3">
                  <span className="text-label text-ink">Grant duration</span>
                  <div className="flex flex-wrap gap-1">
                    {DURATION_PRESETS.map((preset) => (
                      <button
                        key={preset.days}
                        type="button"
                        disabled={busyKey !== null}
                        onClick={() => setDurationDays(preset.days)}
                        className={cn(
                          "rounded-full border px-2.5 py-1 text-micro transition",
                          durationDays === preset.days
                            ? "border-accent bg-accent text-white"
                            : "border-line text-ink-3 hover:text-ink"
                        )}
                      >
                        {preset.label}
                      </button>
                    ))}
                  </div>
                </div>
                <div className="mt-2 flex items-center justify-between gap-3">
                  <label htmlFor="elite-duration" className="text-micro text-ink-3">
                    Custom days (1–3660)
                  </label>
                  <input
                    id="elite-duration"
                    type="number"
                    min={1}
                    max={3660}
                    value={durationDays}
                    disabled={busyKey !== null}
                    onChange={(e) => setDurationDays(Math.trunc(Number(e.target.value)))}
                    className="w-24 rounded-rsm border border-line bg-surface px-2 py-1 text-label text-ink focus:border-accent focus:outline-none disabled:opacity-60"
                  />
                </div>
                <p className="mt-2 text-micro text-ink-3">
                  {durationValid && durationEndsOn
                    ? `Active from approval until ${durationEndsOn.toLocaleDateString(
                        "en-IN"
                      )}  -  no charge is made.`
                    : "Enter a whole number of days between 1 and 3660."}
                </p>
              </div>
            )}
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
                disabled={
                  busyKey !== null ||
                  !REVIEWABLE.has(sheetRow.status) ||
                  (sheetRow.kind === "elite" && !durationValid)
                }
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
