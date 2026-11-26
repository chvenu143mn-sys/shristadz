"use client";

import { useCallback, useEffect, useState } from "react";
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

const tabs = ["Videos", "Reports"] as const;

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
  // Keyset paging: index 0 is the unbounded first page and each Next push
  // stores the cursor of the page it came from. `page` is only a label and an
  // index into these stacks -- it is no longer sent to the API.
  const [page, setPage] = useState(1);
  const [videoCursors, setVideoCursors] = useState<Array<string | null>>([null]);
  const [reportCursors, setReportCursors] = useState<Array<string | null>>([null]);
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

  const load = useCallback(() => {
    const pageIndex = pageIndexFor(page, videoCursors);
    const params = new URLSearchParams({ limit: String(PAGE_SIZE) });
    const videoCursor = videoCursors[pageIndex] ?? null;
    const reportCursor = reportCursors[pageIndex] ?? null;
    if (videoCursor) params.set("videoCursor", videoCursor);
    if (reportCursor) params.set("reportCursor", reportCursor);

    fetch(`/api/moderation?${params.toString()}`, { cache: "no-store" })
      .then((res) => (res.ok ? res.json() : null))
      .then((data) => {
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
          setVideoNext(data.videoNext ?? null);
          setReportNext(data.reportNext ?? null);

          // Every row at this cursor has been judged, so the slice came back
          // empty and carries no next cursor -- Next would be dead with rows
          // still unreviewed behind earlier pages. The head is the only
          // position a cursor cannot outrun, so fall back to it.
          const activeRows = tab === "Videos" ? flaggedRows.length : reportRows.length;
          if (shouldReturnToHead(pageIndex, activeRows)) {
            setPage(1);
            setVideoCursors([null]);
            setReportCursors([null]);
          }
        }
      })
      .catch((err) => console.error(err))
      .finally(() => setLoading(false));
  }, [page, videoCursors, reportCursors, tab]);

  useEffect(() => {
    load();
  }, [load]);

  const updateVideo = useCallback(
    async (id: string, status: string) => {
      if (status === "REMOVED") {
        const target = flagged.find((v) => v.id === id) ?? null;
        setActionError("");
        setRemoveReason("");
        setPendingRemove(target);
        return;
      }
      setBusyId(id);
      setActionError("");
      try {
        const res = await fetch("/api/moderation", {
          method: "PATCH",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ id, status }),
        });
        if (!res.ok) {
          const body = await res.json().catch(() => ({}));
          setActionError(`Action failed (${res.status}): ${body?.error ?? "unknown error"}`);
          return;
        }
        await load();
      } catch (err) {
        console.error(err);
        setActionError("Action failed. Check your connection and try again.");
      } finally {
        setBusyId(null);
      }
    },
    [flagged, load]
  );

  const confirmRemoveVideo = useCallback(async () => {
    if (!pendingRemove || busyId) return;
    const id = pendingRemove.id;
    setPendingRemove(null);
    setBusyId(id);
    setActionError("");
    try {
      const res = await fetch("/api/moderation", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ id, status: "REMOVED", reason: removeReason }),
      });
      if (!res.ok) {
        const body = await res.json().catch(() => ({}));
        setActionError(`Action failed (${res.status}): ${body?.error ?? "unknown error"}`);
        return;
      }
      await load();
    } catch (err) {
      console.error(err);
      setActionError("Action failed. Check your connection and try again.");
    } finally {
      setBusyId(null);
    }
  }, [pendingRemove, busyId, load, removeReason]);

  const updateReport = useCallback(
    async (id: string, status: string) => {
      if (status === "DISMISSED") {
        const target = openReports.find((r) => r.id === id) ?? null;
        setActionError("");
        setPendingDismiss(target);
        return;
      }
      setBusyId(id);
      setActionError("");
      try {
        const res = await fetch("/api/reports", {
          method: "PATCH",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ id, status }),
        });
        if (!res.ok) {
          const body = await res.json().catch(() => ({}));
          setActionError(`Action failed (${res.status}): ${body?.error ?? "unknown error"}`);
          return;
        }
        await load();
      } catch (err) {
        console.error(err);
        setActionError("Action failed. Check your connection and try again.");
      } finally {
        setBusyId(null);
      }
    },
    [openReports, load]
  );

  const confirmDismissReport = useCallback(async () => {
    if (!pendingDismiss || busyId) return;
    const id = pendingDismiss.id;
    setPendingDismiss(null);
    setBusyId(id);
    setActionError("");
    try {
      const res = await fetch("/api/reports", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ id, status: "DISMISSED" }),
      });
      if (!res.ok) {
        const body = await res.json().catch(() => ({}));
        setActionError(`Action failed (${res.status}): ${body?.error ?? "unknown error"}`);
        return;
      }
      await load();
    } catch (err) {
      console.error(err);
      setActionError("Action failed. Check your connection and try again.");
    } finally {
      setBusyId(null);
    }
  }, [pendingDismiss, busyId, load]);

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
              setPage(1);
              setVideoCursors([null]);
              setReportCursors([null]);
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

      {!loading && (tab === "Videos" ? totalReview > 0 : totalReports > 0) && (
        <div className="flex items-center justify-between pb-3">
          <p className="text-micro text-ink-3">
            Showing {tab === "Videos" ? flagged.length : openReports.length} of {tab === "Videos" ? totalReview : totalReports}
          </p>
          <div className="flex items-center gap-2">
            <Button variant="secondary" size="sm" disabled={page <= 1} onClick={() => setPage((p) => Math.max(1, p - 1))}>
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
                setPage((p) => p + 1);
              }}
            >
              Next
            </Button>
          </div>
        </div>
      )}

      {loading ? (
        <p className="py-12 text-center text-micro text-ink-3">Loading queue…</p>
      ) : tab === "Videos" ? (
        <div className="flex flex-col gap-3">
          {flagged.map((v) => {
            const risk = riskPresentation(v.riskScore, v.moderationDecision);
            const reason = v.flagReason ?? v.moderationReasons?.[0] ?? null;
            return (
              <div
                key={v.id}
                className="flex flex-wrap items-center gap-4 rounded-rmd border border-line bg-surface p-4 transition-colors duration-state ease-calm hover:border-white/20"
              >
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
                    <span>{v.creator}</span>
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
                  <Button variant="secondary" size="sm" disabled={busyId === v.id} onClick={() => updateVideo(v.id, "PUBLISHED")}>
                    <Check size={15} /> {busyId === v.id ? "Working…" : "Approve"}
                  </Button>
                  <Button variant="ghost" size="sm" disabled={busyId === v.id} className="text-error hover:text-error" onClick={() => updateVideo(v.id, "REMOVED")}>
                    <Trash2 size={15} /> {busyId === v.id ? "Working…" : "Remove"}
                  </Button>
                </div>
              </div>
            );
          })}
          {flagged.length === 0 && (
            <p className="rounded-rmd border border-line bg-surface py-12 text-center text-label text-ink-3">
              Queue is clear. Nice work.
            </p>
          )}
        </div>
      ) : (
        <div className="flex flex-col gap-3">
          {openReports.map((r) => (
            <div key={r.id} className="flex flex-wrap items-center gap-4 rounded-rmd border border-line bg-surface p-4">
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
                <Button variant="secondary" size="sm" disabled={busyId === r.id} onClick={() => updateReport(r.id, "RESOLVED")}>
                  <Check size={15} /> {busyId === r.id ? "Working…" : "Resolve"}
                </Button>
                <Button variant="ghost" size="sm" disabled={busyId === r.id} className="text-error hover:text-error" onClick={() => updateReport(r.id, "DISMISSED")}>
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
    </>
  );
}
