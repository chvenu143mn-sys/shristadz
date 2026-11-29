"use client";

import { SkeletonRows } from "@/components/admin/Skeleton";
import { useCallback, useEffect, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { PageHeader } from "@/components/admin/PageHeader";
import { PriorityBadge } from "@/components/admin/PriorityBadge";
import { Button } from "@/lib/ui/Button";
import { Sheet } from "@/lib/ui/Sheet";
import { StatusBadge } from "@/components/admin/StatusBadge";
import { Play, Check, Trash2, Eye, TriangleAlert } from "lucide-react";
import { cn } from "@/utils/cn";
import { riskPresentation, riskToneClass } from "@/lib/moderation-display";
import { PAGE_SIZE, pageIndexFor, pushCursor, shouldReturnToHead } from "@/lib/review-page";
import { CreatorTrustDrawer } from "./CreatorTrustDrawer";
import { AdminLoadError } from "@/components/admin/AdminLoadError";
import {
  RISK_BANDS,
  VIDEO_STATUS_FILTERS,
  isVideoFilterActive,
  videoFilterParams,
  type VideoStatusFilter,
} from "@/lib/review-filter";
import { videoTransitionOk } from "@/lib/validate";
import { reportAdminError } from "@/lib/admin-telemetry";

const tabs = ["Videos", "Reports"] as const;

/**
 * Undo re-uses the same transition table the API enforces, so an undo can never
 * push a row into a state the server would reject. The row goes back to the
 * status it held before the action; when that is not directly reachable it
 * returns to the review queue (PENDING), which is always the safe state. Null
 * means no automatic restore is possible.
 */
function undoTarget(from: string, to: string): string | null {
  if (!from || from === to) return null;
  if (videoTransitionOk(to, from)) return from;
  if (from !== "PENDING" && videoTransitionOk(to, "PENDING")) return "PENDING";
  return null;
}

function confirmCopy(action: {
  kind: "approve" | "remove" | "resolve" | "dismiss";
  ids: string[];
}): { title: string; body: string; cta: string } {
  const n = action.ids.length;
  const many = n > 1;
  switch (action.kind) {
    case "approve":
      return {
        title: many ? `Approve ${n} videos?` : "Approve this video?",
        body: many
          ? "They publish immediately and become visible in the app."
          : "It publishes immediately and becomes visible in the app.",
        cta: "Approve",
      };
    case "remove":
      return {
        title: many ? `Remove ${n} videos?` : "Remove this video?",
        body: many
          ? "They are hidden from the app and each creator is notified with the reason below."
          : "It is hidden from the app and the creator is notified with the reason below.",
        cta: "Remove",
      };
    case "resolve":
      return {
        title: many ? `Resolve ${n} reports?` : "Resolve this report?",
        body: many
          ? "They close as resolved and the reporters are notified."
          : "It closes as resolved and the reporter is notified.",
        cta: "Resolve",
      };
    default:
      return {
        title: many ? `Dismiss ${n} reports?` : "Dismiss this report?",
        body: many
          ? "They close without action being taken."
          : "It closes without action being taken.",
        cta: "Dismiss",
      };
  }
}

type FlaggedVideo = {
  id: string;
  caption: string;
  creator: string;
  creatorId?: string | null;
  views: number;
  status: string;
  priority?: boolean;
  thumbnailUrl?: string | null;
  riskScore?: number;
  flagReason?: string;
  moderationDecision?: string | null;
  moderationReasons?: string[];
  createdAt?: string | null;
};

type ReportRow = {
  id: string;
  reason: string;
  description: string;
  reporter: string;
  target: string;
  targetType: string;
  date: string;
  priority?: boolean;
};

export default function ModerationPage() {
  const router = useRouter();
  const [tab, setTab] = useState<(typeof tabs)[number]>("Videos");
  const [flagged, setFlagged] = useState<FlaggedVideo[]>([]);
  const [openReports, setOpenReports] = useState<ReportRow[]>([]);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState(false);
  // Keyset paging: index 0 is the unbounded first page and each Next push
  // stores the cursor of the page it came from. `page` is only a label and an
  // index into these stacks -- it is no longer sent to the API.
  const [page, setPage] = useState(1);
  const [videoCursors, setVideoCursors] = useState<Array<string | null>>([null]);
  const [reportCursors, setReportCursors] = useState<Array<string | null>>([null]);
  // Narrowing is server-side: the cursor is a position in the filtered set, so
  // applying a filter here would page over hidden rows and skip.
  const [statusFilter, setStatusFilter] = useState<VideoStatusFilter>("all");
  const [minRisk, setMinRisk] = useState(0);
  const [duplicatesOnly, setDuplicatesOnly] = useState(false);
  const [sampledOnly, setSampledOnly] = useState(false);
  const [drawerCreatorId, setDrawerCreatorId] = useState<string | null>(null);
  const [filteredTotal, setFilteredTotal] = useState<number | null>(null);
  const [videoNext, setVideoNext] = useState<string | null>(null);
  const [reportNext, setReportNext] = useState<string | null>(null);
  const [totalFlagged, setTotalFlagged] = useState(0);
  const [totalPending, setTotalPending] = useState(0);
  const [totalReview, setTotalReview] = useState(0);
  const [totalReports, setTotalReports] = useState(0);
  const [busyId, setBusyId] = useState<string | null>(null);
  const [actionError, setActionError] = useState("");
  const [pendingRemove, setPendingRemove] = useState<FlaggedVideo | null>(null);
  const [pendingDismiss, setPendingDismiss] = useState<ReportRow | null>(null);
  const [removeReason, setRemoveReason] = useState("");
  // H-9: bulk review, a confirmation on approve, undo, and keyboard review.
  // Selection is per tab and cleared whenever the tab or the page changes.
  const [selectedIds, setSelectedIds] = useState<string[]>([]);
  const [confirmAction, setConfirmAction] = useState<{
    kind: "approve" | "remove" | "resolve" | "dismiss";
    ids: string[];
  } | null>(null);
  const [confirmReason, setConfirmReason] = useState("");
  const [bulkProgress, setBulkProgress] = useState<{ done: number; total: number } | null>(null);
  const [undoBatch, setUndoBatch] = useState<{
    kind: "video" | "report";
    label: string;
    entries: Array<{ id: string; from: string; to: string }>;
  } | null>(null);
  const [focusIndex, setFocusIndex] = useState(0);

  const resetToHead = useCallback(() => {
    setPage(1);
    setVideoCursors([null]);
    setReportCursors([null]);
    setFocusIndex(0);
  }, []);

  // Responses can land out of order (a page of 50 signed thumbnails is much
  // slower than a short one), and an older page would then overwrite a newer
  // one under the wrong page label. Only the newest request may write.
  const requestSeq = useRef(0);

  const load = useCallback(() => {
    const seq = ++requestSeq.current;
    setLoadError(false);
    const pageIndex = pageIndexFor(page, videoCursors);
    const params = new URLSearchParams({ limit: String(PAGE_SIZE) });
    for (const [key, value] of Object.entries(
      videoFilterParams({ status: statusFilter, minRisk, duplicatesOnly, sampledOnly })
    )) {
      params.set(key, value);
    }
    const videoCursor = videoCursors[pageIndex] ?? null;
    const reportCursor = reportCursors[pageIndex] ?? null;
    if (videoCursor) params.set("videoCursor", videoCursor);
    if (reportCursor) params.set("reportCursor", reportCursor);

    fetch(`/api/moderation?${params.toString()}`, { cache: "no-store" })
      .then((res) => (res.ok ? res.json() : null))
      .then((data) => {
        if (seq !== requestSeq.current) return;
        if (data) {
          const flaggedRows: FlaggedVideo[] = data.flagged ?? [];
          const reportRows: ReportRow[] = data.openReports ?? [];
          // Server order is authoritative: the next cursor comes from the last
          // row, so re-sorting here would make Next skip or repeat rows.
          setFlagged(flaggedRows);
          setOpenReports(reportRows);
          setTotalFlagged(data.totalFlagged ?? 0);
          setTotalPending(data.totalPending ?? 0);
          setTotalReview(data.totalReview ?? (data.totalFlagged ?? 0) + (data.totalPending ?? 0));
          setTotalReports(data.totalReports ?? 0);
          setFilteredTotal(data.videoFilteredTotal ?? null);
          setVideoNext(data.videoNext ?? null);
          setReportNext(data.reportNext ?? null);

          // Every row at this cursor has been judged, so the slice came back
          // empty and carries no next cursor -- Next would be dead with rows
          // still unreviewed behind earlier pages. The head is the only
          // position a cursor cannot outrun, so fall back to it.
          const activeRows = tab === "Videos" ? flaggedRows.length : reportRows.length;
          if (shouldReturnToHead(pageIndex, activeRows)) resetToHead();
        } else {
          setLoadError(true);
        }
      })
      .catch((err) => {
        if (seq !== requestSeq.current) return;
        reportAdminError(err, "moderation");
        setLoadError(true);
      })
      .finally(() => {
        if (seq === requestSeq.current) setLoading(false);
      });
  }, [page, videoCursors, reportCursors, tab, statusFilter, minRisk, duplicatesOnly, sampledOnly, resetToHead]);

  useEffect(() => {
    const timer = setTimeout(() => load(), 0);
    return () => clearTimeout(timer);
  }, [load]);

  // One write path for single and bulk actions: sequential, so a partial
  // failure is reported honestly instead of leaving an unknown number applied.
  const patchOne = useCallback(
    async (kind: "video" | "report", id: string, status: string, reason?: string) => {
      try {
        const res = await fetch(kind === "video" ? "/api/moderation" : "/api/reports", {
          method: "PATCH",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify(kind === "video" ? { id, status, reason } : { id, status }),
        });
        if (!res.ok) {
          const body = await res.json().catch(() => ({}));
          return { ok: false, error: `Action failed (${res.status}): ${body?.error ?? "unknown error"}` };
        }
        return { ok: true };
      } catch (err) {
        reportAdminError(err, "moderation");
        return { ok: false, error: "Action failed. Check your connection and try again." };
      }
    },
    []
  );

  const runBatch = useCallback(
    async (kind: "video" | "report", ids: string[], status: string, reason?: string) => {
      if (ids.length === 0) return;
      setActionError("");
      setUndoBatch(null);
      if (ids.length === 1) setBusyId(ids[0]);
      setBulkProgress({ done: 0, total: ids.length });
      const entries: Array<{ id: string; from: string; to: string }> = [];
      const failures: string[] = [];
      for (const [i, id] of ids.entries()) {
        const previous =
          kind === "video"
            ? (flagged.find((v) => v.id === id)?.status ?? "").toUpperCase()
            : "OPEN";
        const result = await patchOne(kind, id, status, reason);
        if (result.ok && previous && previous !== status) entries.push({ id, from: previous, to: status });
        if (!result.ok && result.error) failures.push(result.error);
        setBulkProgress({ done: i + 1, total: ids.length });
      }
      setBulkProgress(null);
      setBusyId(null);
      setSelectedIds([]);
      if (failures.length) {
        setActionError(
          failures.length === ids.length
            ? failures[0]
            : `${failures.length} of ${ids.length} failed. ${failures[0]}`
        );
      }
      if (entries.length) {
        const noun = kind === "video" ? (entries.length === 1 ? "video" : "videos") : entries.length === 1 ? "report" : "reports";
        const verb =
          status === "PUBLISHED"
            ? "Approved"
            : status === "REMOVED"
              ? "Removed"
              : status === "RESOLVED"
                ? "Resolved"
                : status === "DISMISSED"
                  ? "Dismissed"
                  : "Updated";
        setUndoBatch({ kind, label: `${verb} ${entries.length} ${noun}`, entries });
      }
      load();
    },
    [flagged, load, patchOne]
  );

  const undoLast = useCallback(async () => {
    if (!undoBatch) return;
    const batch = undoBatch;
    setUndoBatch(null);
    setActionError("");
    setBulkProgress({ done: 0, total: batch.entries.length });
    const failures: string[] = [];
    for (const [i, entry] of batch.entries.entries()) {
      // Reports have no transition table, so reopening is always allowed.
      // Videos must satisfy the same table the API enforces; when the exact
      // prior status is unreachable the row goes back into the review queue.
      const target =
        batch.kind === "report" ? "OPEN" : undoTarget(entry.from, entry.to);
      if (!target) {
        failures.push(`"${entry.id}" cannot be restored automatically.`);
        continue;
      }
      const result = await patchOne(batch.kind, entry.id, target);
      if (!result.ok && result.error) failures.push(result.error);
      setBulkProgress({ done: i + 1, total: batch.entries.length });
    }
    setBulkProgress(null);
    if (failures.length) setActionError(failures[0]);
    load();
  }, [undoBatch, patchOne, load]);

  const confirmRemoveVideo = useCallback(() => {
    if (!pendingRemove) return;
    const id = pendingRemove.id;
    setPendingRemove(null);
    void runBatch("video", [id], "REMOVED", removeReason);
  }, [pendingRemove, runBatch, removeReason]);

  const confirmDismissReport = useCallback(() => {
    if (!pendingDismiss) return;
    const id = pendingDismiss.id;
    setPendingDismiss(null);
    void runBatch("report", [id], "DISMISSED");
  }, [pendingDismiss, runBatch]);

  const confirmPendingAction = useCallback(() => {
    if (!confirmAction) return;
    const { kind, ids } = confirmAction;
    setConfirmAction(null);
    if (kind === "approve") void runBatch("video", ids, "PUBLISHED");
    else if (kind === "remove") void runBatch("video", ids, "REMOVED", confirmReason);
    else if (kind === "resolve") void runBatch("report", ids, "RESOLVED");
    else void runBatch("report", ids, "DISMISSED");
    setConfirmReason("");
  }, [confirmAction, confirmReason, runBatch]);

  const requestVideoStatus = useCallback(
    (video: FlaggedVideo, status: "PUBLISHED" | "REMOVED") => {
      setActionError("");
      if (status === "REMOVED") {
        setRemoveReason("");
        setPendingRemove(video);
        return;
      }
      setConfirmAction({ kind: "approve", ids: [video.id] });
    },
    []
  );

  const requestReportStatus = useCallback(
    (report: ReportRow, status: "RESOLVED" | "DISMISSED") => {
      setActionError("");
      if (status === "DISMISSED") {
        setPendingDismiss(report);
        return;
      }
      setConfirmAction({ kind: "resolve", ids: [report.id] });
    },
    []
  );

  const pageIds = tab === "Videos" ? flagged.map((v) => v.id) : openReports.map((r) => r.id);
  const allOnPageSelected = pageIds.length > 0 && pageIds.every((id) => selectedIds.includes(id));
  const pendingCopy = confirmAction ? confirmCopy(confirmAction) : null;

  const toggleSelected = useCallback((id: string) => {
    setSelectedIds((prev) => (prev.includes(id) ? prev.filter((x) => x !== id) : [...prev, id]));
  }, []);

  // Keyboard review, mirroring the video detail page: J/K (or arrows) move,
  // A approves/resolves, R removes/dismisses, O opens. Never fires while a
  // dialog is open or while the operator is typing in a field.
  useEffect(() => {
    const onKey = (event: KeyboardEvent) => {
      if (event.metaKey || event.ctrlKey || event.altKey) return;
      const target = event.target as HTMLElement | null;
      if (target) {
        const tag = target.tagName;
        if (tag === "INPUT" || tag === "TEXTAREA" || tag === "SELECT" || target.isContentEditable) return;
      }
      if (pendingRemove || pendingDismiss || confirmAction) return;
      const rows: Array<FlaggedVideo | ReportRow> = tab === "Videos" ? flagged : openReports;
      if (rows.length === 0) return;
      const key = event.key.toLowerCase();
      if (key === "j" || event.key === "ArrowDown") {
        event.preventDefault();
        setFocusIndex((i) => Math.min(rows.length - 1, i + 1));
        return;
      }
      if (key === "k" || event.key === "ArrowUp") {
        event.preventDefault();
        setFocusIndex((i) => Math.max(0, i - 1));
        return;
      }
      const row = rows[Math.min(focusIndex, rows.length - 1)];
      if (!row) return;
      if (key === "o") {
        event.preventDefault();
        router.push(tab === "Videos" ? `/videos/${row.id}` : `/reports/${row.id}`);
        return;
      }
      if (key === "a") {
        event.preventDefault();
        if (tab === "Videos") requestVideoStatus(row as FlaggedVideo, "PUBLISHED");
        else requestReportStatus(row as ReportRow, "RESOLVED");
        return;
      }
      if (key === "r" || key === "x") {
        event.preventDefault();
        if (tab === "Videos") requestVideoStatus(row as FlaggedVideo, "REMOVED");
        else requestReportStatus(row as ReportRow, "DISMISSED");
      }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [
    tab,
    flagged,
    openReports,
    focusIndex,
    pendingRemove,
    pendingDismiss,
    confirmAction,
    router,
    requestVideoStatus,
    requestReportStatus,
  ]);

  return (
    <>
      <PageHeader
        title="Moderation queue"
        description={`${totalReview + totalReports} items awaiting review · ${totalPending} pending, ${totalFlagged} flagged`}
      />

      {actionError && (
        <p role="alert" className="mb-3 rounded-rsm border border-like/20 bg-like/10 px-3 py-2 text-micro text-error">
          {actionError}
        </p>
      )}

      <div className="flex gap-1.5 pb-4">
        {tabs.map((t) => (
          <button
            key={t}
            type="button"
            onClick={() => {
              if (t === tab) return;
              setTab(t);
              resetToHead();
            }}
            className={cn(
              "rounded-full border px-4 py-1.5 text-label font-medium transition-colors duration-state ease-calm",
              tab === t ? "border-accent bg-accent-soft text-accent" : "border-line bg-surface text-ink-2 hover:text-ink"
            )}
          >
            {t}
            <span className="ml-1.5 rounded-full bg-warning/15 px-1.5 py-0.5 text-micro text-warning">
              {t === "Videos" ? totalReview : totalReports}
            </span>
          </button>
        ))}
      </div>

      {tab === "Videos" && (
        <div className="flex flex-wrap items-center gap-2 pb-3">
          {VIDEO_STATUS_FILTERS.map((s) => (
            <button
              key={s}
              type="button"
              onClick={() => {
                setStatusFilter(s);
                // `sampled=1` only exists on the auto-published view, and the
                // parser rejects it elsewhere, so drop it when leaving.
                if (s !== "auto-published") setSampledOnly(false);
                resetToHead();
              }}
              className={cn(
                "rounded-full border px-3 py-1.5 text-micro font-medium capitalize transition-colors duration-state ease-calm",
                statusFilter === s ? "border-accent bg-accent-soft text-accent" : "border-line bg-surface text-ink-2 hover:text-ink"
              )}
            >
              {s}
            </button>
          ))}
          <label className="flex items-center gap-1.5 text-micro text-ink-3">
            Risk at least
            <select
              value={minRisk}
              onChange={(e) => {
                setMinRisk(Number(e.target.value));
                resetToHead();
              }}
              className="h-8 rounded-rsm border border-line bg-surface px-2 text-micro text-ink focus:border-accent focus:outline-none"
            >
              {RISK_BANDS.map((band) => (
                <option key={band} value={band}>
                  {band === 0 ? "Any" : band}
                </option>
              ))}
            </select>
          </label>
          <button
            type="button"
            aria-pressed={duplicatesOnly}
            onClick={() => {
              setDuplicatesOnly((v) => !v);
              resetToHead();
            }}
            className={cn(
              "rounded-full border px-3 py-1.5 text-micro font-medium transition-colors duration-state ease-calm",
              duplicatesOnly ? "border-accent bg-accent-soft text-accent" : "border-line bg-surface text-ink-2 hover:text-ink"
            )}
          >
            Auto-flagged duplicates
          </button>
          {statusFilter === "auto-published" && (
            <button
              type="button"
              aria-pressed={sampledOnly}
              onClick={() => {
                setSampledOnly((v) => !v);
                resetToHead();
              }}
              className={cn(
                "rounded-full border px-3 py-1.5 text-micro font-medium transition-colors duration-state ease-calm",
                sampledOnly ? "border-accent bg-accent-soft text-accent" : "border-line bg-surface text-ink-2 hover:text-ink"
              )}
            >
              Sampled only
            </button>
          )}
        </div>
      )}

      {!loading && (tab === "Videos" ? (filteredTotal ?? totalReview) > 0 : totalReports > 0) && (
        <div className="flex items-center justify-between pb-3">
          <p className="text-micro text-ink-3">
            Showing {tab === "Videos" ? flagged.length : openReports.length} of{" "}
            {tab === "Videos" ? (filteredTotal ?? totalReview) : totalReports}
          </p>
          <div className="flex items-center gap-2">
            <Button
              variant="secondary"
              size="sm"
              disabled={page <= 1}
              onClick={() => {
                setFocusIndex(0);
                setPage((p) => Math.max(1, p - 1));
              }}
            >
              Previous
            </Button>
            <span className="text-micro text-ink-3">Page {page}</span>
            <Button
              variant="secondary"
              size="sm"
              disabled={tab === "Videos" ? !videoNext : !reportNext}
              onClick={() => {
                const cursor = tab === "Videos" ? videoNext : reportNext;
                if (!cursor) return;
                const setCursors = tab === "Videos" ? setVideoCursors : setReportCursors;
                setCursors((prev) => pushCursor(prev, page, cursor));
                setFocusIndex(0);
                setPage((p) => p + 1);
              }}
            >
              Next
            </Button>
          </div>
        </div>
      )}

      {!loading && !loadError && pageIds.length > 0 && (
        <div className="mb-3 flex flex-wrap items-center gap-2 rounded-rmd border border-line bg-surface px-3 py-2">
          <label className="flex items-center gap-2 text-micro text-ink-2">
            <input
              type="checkbox"
              checked={allOnPageSelected}
              onChange={(e) => setSelectedIds(e.target.checked ? pageIds : [])}
              aria-label="Select every row on this page"
              className="h-4 w-4 accent-accent"
            />
            {selectedIds.length > 0 ? `${selectedIds.length} selected` : "Select all"}
          </label>
          {selectedIds.length > 0 && !bulkProgress && (
            <>
              <Button
                variant="secondary"
                size="sm"
                onClick={() => setConfirmAction({ kind: tab === "Videos" ? "approve" : "resolve", ids: selectedIds })}
              >
                <Check size={15} /> {tab === "Videos" ? "Approve" : "Resolve"}
              </Button>
              <Button
                variant="ghost"
                size="sm"
                className="text-error hover:text-error"
                onClick={() => {
                  setConfirmReason("");
                  setConfirmAction({ kind: tab === "Videos" ? "remove" : "dismiss", ids: selectedIds });
                }}
              >
                <Trash2 size={15} /> {tab === "Videos" ? "Remove" : "Dismiss"}
              </Button>
              <button
                type="button"
                onClick={() => setSelectedIds([])}
                className="text-micro text-ink-3 underline-offset-2 hover:text-ink hover:underline"
              >
                Clear
              </button>
            </>
          )}
          {bulkProgress && (
            <span className="text-micro text-ink-3" aria-live="polite">
              Working… {bulkProgress.done}/{bulkProgress.total}
            </span>
          )}
          {undoBatch && !bulkProgress && (
            <span className="ml-auto flex items-center gap-2 text-micro text-ink-3">
              {undoBatch.label}
              <button
                type="button"
                onClick={() => void undoLast()}
                className="rounded-rsm border border-line px-2 py-1 text-micro font-medium text-ink transition-colors duration-state ease-calm hover:text-accent"
              >
                Undo
              </button>
            </span>
          )}
        </div>
      )}

      {loadError ? (
        <AdminLoadError
          title={tab === "Videos" ? "Couldn't load the moderation queue" : "Couldn't load open reports"}
          onRetry={load}
        />
      ) : loading ? (
        <SkeletonRows label="Loading queue…" />
      ) : tab === "Videos" ? (
        <div className="flex flex-col gap-3">
          {flagged.map((v, i) => {
            const risk = riskPresentation(v.riskScore, v.moderationDecision);
            const reason = v.flagReason ?? v.moderationReasons?.[0] ?? null;
            return (
              <div
                key={v.id}
                className={cn(
                  "flex flex-wrap items-center gap-4 rounded-rmd border bg-surface p-4 transition-colors duration-state ease-calm",
                  focusIndex === i ? "border-accent" : "border-line hover:border-white/20"
                )}
              >
                <input
                  type="checkbox"
                  checked={selectedIds.includes(v.id)}
                  onChange={() => toggleSelected(v.id)}
                  aria-label={`Select ${v.caption}`}
                  className="h-4 w-4 shrink-0 accent-accent"
                />
                {v.thumbnailUrl ? (
                  /* eslint-disable-next-line @next/next/no-img-element */
                  <img
                    src={v.thumbnailUrl}
                    alt=""
                    loading="lazy"
                    className="h-20 w-14 shrink-0 rounded-rsm border border-line object-cover"
                  />
                ) : (
                  <span className="flex h-20 w-14 shrink-0 items-center justify-center rounded-rsm bg-gradient-to-b from-white/12 to-white/4">
                    <Play size={18} className="text-ink-2" />
                  </span>
                )}
                <div className="min-w-0 flex-1">
                  <button
                    type="button"
                    onClick={() => router.push(`/videos/${v.id}`)}
                    className="block max-w-full truncate text-left font-medium text-ink hover:underline"
                  >
                    {v.caption}
                  </button>
                  <p className="flex flex-wrap items-center gap-2 pt-0.5 text-label text-ink-2">
                    {v.creatorId ? (
                      <button
                        type="button"
                        onClick={() => setDrawerCreatorId(v.creatorId ?? null)}
                        className="hover:text-ink hover:underline"
                      >
                        {v.creator}
                      </button>
                    ) : (
                      <span>{v.creator}</span>
                    )}
                    {v.priority && <PriorityBadge />}
                    <span>· {v.views.toLocaleString()} views</span>
                  </p>
                  <div className="flex flex-wrap items-center gap-2 pt-2">
                    <StatusBadge status={v.status.toLowerCase()} />
                    <span
                      className="flex items-center gap-1 rounded-full bg-white/8 px-2 py-0.5 text-micro"
                      title={risk.title}
                    >
                      <TriangleAlert size={11} className={riskToneClass(risk.level)} />
                      {risk.scored ? (
                        <>
                          Risk{" "}
                          <span className={cn("font-semibold tabular-nums", riskToneClass(risk.level))}>
                            {risk.score}
                          </span>
                        </>
                      ) : (
                        <span className={riskToneClass(risk.level)}>{risk.label}</span>
                      )}
                    </span>
                    {reason && <span className="truncate text-micro text-ink-3">{reason}</span>}
                  </div>
                </div>
                <div className="flex gap-2">
                  <Button variant="secondary" size="sm" onClick={() => router.push(`/videos/${v.id}`)}>
                    <Eye size={15} /> Review
                  </Button>
                  <Button variant="secondary" size="sm" disabled={busyId === v.id} onClick={() => requestVideoStatus(v, "PUBLISHED")}>
                    <Check size={15} /> {busyId === v.id ? "Working…" : "Approve"}
                  </Button>
                  <Button variant="ghost" size="sm" disabled={busyId === v.id} className="text-error hover:text-error" onClick={() => requestVideoStatus(v, "REMOVED")}>
                    <Trash2 size={15} /> {busyId === v.id ? "Working…" : "Remove"}
                  </Button>
                </div>
              </div>
            );
          })}
          {flagged.length === 0 && (
            <p className="rounded-rmd border border-line bg-surface py-12 text-center text-label text-ink-3">
              {isVideoFilterActive({ status: statusFilter, minRisk, duplicatesOnly, sampledOnly })
                ? "No videos match these filters."
                : "Queue is clear. Nice work."}
            </p>
          )}
        </div>
      ) : (
        <div className="flex flex-col gap-3">
          {openReports.map((r, i) => (
            <div
              key={r.id}
              className={cn(
                "flex flex-wrap items-center gap-4 rounded-rmd border bg-surface p-4 transition-colors duration-state ease-calm",
                focusIndex === i ? "border-accent" : "border-line hover:border-white/20"
              )}
            >
              <input
                type="checkbox"
                checked={selectedIds.includes(r.id)}
                onChange={() => toggleSelected(r.id)}
                aria-label={`Select report on ${r.target}`}
                className="h-4 w-4 shrink-0 accent-accent"
              />
              <div className="min-w-0 flex-1">
                <p className="flex flex-wrap items-center gap-2 font-medium text-ink">
                  <span>{r.target}</span>
                  {r.priority && <PriorityBadge />}
                </p>
                <p className="pt-0.5 text-label text-ink-2">by {r.reporter} · {r.reason}</p>
                <p className="pt-1 text-micro text-ink-3">{r.date} · {r.targetType}</p>
              </div>
              <div className="flex gap-2">
                <Button variant="primary" size="sm" onClick={() => router.push(`/reports/${r.id}`)}>
                  <Eye size={15} /> Open
                </Button>
                <Button variant="secondary" size="sm" disabled={busyId === r.id} onClick={() => requestReportStatus(r, "RESOLVED")}>
                  <Check size={15} /> {busyId === r.id ? "Working…" : "Resolve"}
                </Button>
                <Button variant="ghost" size="sm" disabled={busyId === r.id} className="text-error hover:text-error" onClick={() => requestReportStatus(r, "DISMISSED")}>
                  <Trash2 size={15} /> {busyId === r.id ? "Working…" : "Dismiss"}
                </Button>
              </div>
            </div>
          ))}
          {openReports.length === 0 && (
            <p className="rounded-rmd border border-line bg-surface py-12 text-center text-label text-ink-3">
              No open reports.
            </p>
          )}
        </div>
      )}

      <Sheet
        open={confirmAction !== null && pendingCopy !== null}
        onOpenChange={(open) => {
          if (!open) {
            setConfirmAction(null);
            setConfirmReason("");
          }
        }}
      >
        <div style={{ padding: 20 }}>
          <h2 style={{ margin: 0, fontSize: 16, fontWeight: 700 }}>{pendingCopy?.title ?? "Confirm"}</h2>
          <p className="text-micro text-ink-2" style={{ marginTop: 8 }}>
            {pendingCopy?.body ?? ""}
          </p>
          {confirmAction?.kind === "remove" && (
            <textarea
              value={confirmReason}
              onChange={(e) => setConfirmReason(e.target.value)}
              placeholder="Reason for removal (recorded in audit log, sent to each creator)"
              rows={3}
              style={{ width: "100%", marginTop: 12, padding: 8, borderRadius: 8, border: "1px solid rgba(255,255,255,.12)", background: "rgba(255,255,255,.06)", color: "inherit", fontSize: 13 }}
            />
          )}
          <div style={{ display: "flex", gap: 10, marginTop: 16 }}>
            <Button
              variant="secondary"
              fullWidth
              disabled={bulkProgress !== null}
              onClick={() => {
                setConfirmAction(null);
                setConfirmReason("");
              }}
            >
              Cancel
            </Button>
            <Button
              variant="primary"
              fullWidth
              className={confirmAction?.kind === "remove" || confirmAction?.kind === "dismiss" ? "bg-like text-white hover:brightness-110" : undefined}
              disabled={bulkProgress !== null}
              onClick={confirmPendingAction}
            >
              {bulkProgress ? "Working…" : pendingCopy?.cta ?? "Confirm"}
            </Button>
          </div>
        </div>
      </Sheet>

      <Sheet open={pendingRemove !== null} onOpenChange={(open) => { if (!open) setPendingRemove(null); }}>
        <div style={{ padding: 20 }}>
          <h2 style={{ margin: 0, fontSize: 16, fontWeight: 700 }}>Remove this video?</h2>
          <p className="text-micro text-ink-2" style={{ marginTop: 8 }}>
            {pendingRemove ? `“${pendingRemove.caption}” by ${pendingRemove.creator} will be hidden from the app.` : "This hides it from the app."}
          </p>
          <textarea
            value={removeReason}
            onChange={(e) => setRemoveReason(e.target.value)}
            placeholder="Reason for removal (recorded in audit log, sent to creator)"
            rows={3}
            style={{ width: "100%", marginTop: 12, padding: 8, borderRadius: 8, border: "1px solid rgba(255,255,255,.12)", background: "rgba(255,255,255,.06)", color: "inherit", fontSize: 13 }}
          />
          <div style={{ display: "flex", gap: 10, marginTop: 16 }}>
            <Button variant="secondary" fullWidth onClick={() => setPendingRemove(null)}>
              Keep
            </Button>
            <Button
              variant="primary"
              fullWidth
              className="bg-like text-white hover:brightness-110"
              disabled={busyId !== null}
              onClick={confirmRemoveVideo}
            >
              {busyId !== null ? "Removing…" : "Remove"}
            </Button>
          </div>
        </div>
      </Sheet>

      <Sheet open={pendingDismiss !== null} onOpenChange={(open) => { if (!open) setPendingDismiss(null); }}>
        <div style={{ padding: 20 }}>
          <h2 style={{ margin: 0, fontSize: 16, fontWeight: 700 }}>Dismiss this report?</h2>
          <p className="text-micro text-ink-2" style={{ marginTop: 8 }}>
            {pendingDismiss ? `Report on ${pendingDismiss.target} (${pendingDismiss.reason}) will be closed without action.` : "This closes the report without action."}
          </p>
          <div style={{ display: "flex", gap: 10, marginTop: 16 }}>
            <Button variant="secondary" fullWidth onClick={() => setPendingDismiss(null)}>
              Keep
            </Button>
            <Button
              variant="primary"
              fullWidth
              className="bg-like text-white hover:brightness-110"
              disabled={busyId !== null}
              onClick={confirmDismissReport}
            >
              {busyId !== null ? "Dismissing…" : "Dismiss"}
            </Button>
          </div>
        </div>
      </Sheet>

      <CreatorTrustDrawer
        creatorId={drawerCreatorId}
        onClose={() => setDrawerCreatorId(null)}
      />
    </>
  );
}
