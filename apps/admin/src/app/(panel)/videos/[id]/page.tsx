"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import Link from "next/link";
import { useParams, notFound, useRouter } from "next/navigation";
import {
  ChevronLeft,
  ChevronRight,
  ExternalLink,
  ShieldAlert,
  ShieldCheck,
  TriangleAlert,
} from "lucide-react";
import { PageHeader } from "@/components/admin/PageHeader";
import { PriorityBadge } from "@/components/admin/PriorityBadge";
import { StatusBadge } from "@/components/admin/StatusBadge";
import { Button } from "@/lib/ui/Button";
import { cn } from "@/utils/cn";
import { riskPresentation, riskToneClass, UNSCORED_RISK_TITLE } from "@/lib/moderation-display";

const MAIN_SITE =
  process.env.NEXT_PUBLIC_MAIN_SITE_URL?.replace(/\/$/, "") || "https://www.getnayi.com";

type VideoDetail = {
  id: string;
  title: string;
  description: string | null;
  status: string;
  thumbnailUrl: string | null;
  videoUrl: string | null;
  createdAt: string | null;
  updatedAt: string | null;
  viewCount: number;
  likeCount: number;
  commentCount: number;
  shareCount: number;
  saveCount: number;
  duration: number | null;
  audience: string | null;
  contentType: string | null;
  concerns: string[];
  skinTypes: string[];
  priceBand: string | null;
  disclosure: string | null;
  rejectionReason: string | null;
  riskScore: number;
  moderationDecision: string | null;
  moderationLabels: unknown;
  moderationReasons: string[];
  moderatedAt: string | null;
  category: string | null;
};

type CreatorDetail = {
  id: string;
  name: string | null;
  username: string | null;
  image: string | null;
  role: string;
  plan: string;
  planStatus: string | null;
  accountStatus: string | null;
  createdAt: string | null;
  isAdmin: boolean;
} | null;

type ReportItem = {
  id: string;
  reason: string;
  description: string;
  status: string;
  createdAt: string;
  reporter: string;
};

type AuditItem = {
  id: string;
  action: string;
  before: unknown;
  after: unknown;
  createdAt: string;
  admin: string;
};

type DetailResponse = {
  video: VideoDetail;
  creator: CreatorDetail;
  creatorStats: Record<string, number>;
  playback: { hlsUrl: string | null; ready: boolean; reason: string | null };
  reports: ReportItem[];
  audit: AuditItem[];
  queue: { prevId: string | null; nextId: string | null } | null;
};

type Action = "PUBLISHED" | "REJECTED" | "REMOVED";

/**
 * What an audit row actually did, for the per-video trail. Bulk judgements now
 * write one row per video (`after.bulk`), so without this the list reads
 * "video.bulk_status_update" fifty times with no indication of the decision or
 * the reason the creator was given.
 */
function auditDetail(after: unknown) {
  if (!after || typeof after !== "object" || Array.isArray(after)) return null;
  const record = after as Record<string, unknown>;
  const status = typeof record.status === "string" ? record.status : null;
  const reason = typeof record.reason === "string" && record.reason.trim() ? record.reason.trim() : null;
  if (!status && !reason) return null;
  return [status, reason ? `Reason: ${reason}` : null].filter(Boolean).join(" · ");
}

function formatDates(value: string | null) {
  if (!value) return "—";
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return "—";
  return date.toLocaleString("en-IN", {
    day: "numeric",
    month: "short",
    year: "numeric",
    hour: "2-digit",
    minute: "2-digit",
  });
}

/**
 * HLS player for the review console.
 *
 * The stored `videoUrl` is a signed playlist: the Stream pull zone enforces a
 * directory token, so a raw <video src> 403s. Safari plays it natively; every
 * other browser needs hls.js, loaded lazily so the list route never pays for it.
 */
function VideoPlayer({ src, poster }: { src: string | null; poster: string | null }) {
  const videoRef = useRef<HTMLVideoElement | null>(null);
  // Tagged with the src it belongs to, so changing videos cannot show the last
  // video's failure and the effect never has to reset state synchronously.
  const [failure, setFailure] = useState<{ src: string; message: string } | null>(null);
  const error = failure && src && failure.src === src ? failure.message : null;

  useEffect(() => {
    const element = videoRef.current;
    if (!element || !src) return;

    let destroy: (() => void) | undefined;
    let cancelled = false;

    if (element.canPlayType("application/vnd.apple.mpegurl")) {
      element.src = src;
      return () => {
        element.removeAttribute("src");
        element.load();
      };
    }

    void import("hls.js")
      .then(({ default: Hls }) => {
        if (cancelled) return;
        if (!Hls.isSupported()) {
          setFailure({ src, message: "This browser cannot play HLS video." });
          return;
        }
        const hls = new Hls({ enableWorker: false });
        hls.loadSource(src);
        hls.attachMedia(element);
        hls.on(Hls.Events.ERROR, (_event, data) => {
          if (data.fatal) setFailure({ src, message: "Playback failed. The asset may still be encoding." });
        });
        destroy = () => hls.destroy();
      })
      .catch(() => setFailure({ src, message: "Could not load the video player." }));

    return () => {
      cancelled = true;
      destroy?.();
    };
  }, [src]);

  if (!src) {
    return (
      <div className="flex aspect-[9/16] max-h-[70vh] w-full items-center justify-center rounded-rmd border border-line bg-black text-label text-ink-3">
        No playable asset
      </div>
    );
  }

  return (
    <div className="relative overflow-hidden rounded-rmd border border-line bg-black">
      <video
        ref={videoRef}
        controls
        playsInline
        poster={poster ?? undefined}
        className="mx-auto max-h-[70vh] w-full bg-black object-contain"
      />
      {error && (
        <p className="absolute inset-x-0 bottom-0 bg-black/80 px-3 py-2 text-micro text-error">{error}</p>
      )}
    </div>
  );
}

export default function VideoDetailPage() {
  const params = useParams<{ id: string }>();
  const router = useRouter();
  const id = params?.id;

  const [data, setData] = useState<DetailResponse | null>(null);
  const [loading, setLoading] = useState(true);
  const [missing, setMissing] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [actionError, setActionError] = useState<string | null>(null);
  const [reason, setReason] = useState("");
  const [confirm, setConfirm] = useState<Action | null>(null);
  const [rescoring, setRescoring] = useState(false);
  const [rescoreNote, setRescoreNote] = useState<string | null>(null);

  const load = useCallback(async () => {
    if (!id) return;
    setLoading(true);
    setError(null);
    try {
      const res = await fetch(`/api/videos/${id}?queue=review`, { cache: "no-store" });
      if (res.status === 404) {
        setMissing(true);
        setData(null);
        return;
      }
      if (!res.ok) {
        setError("Could not load this video");
        setData(null);
        return;
      }
      setMissing(false);
      setData(await res.json());
    } catch {
      setError("Could not load this video");
    } finally {
      setLoading(false);
    }
  }, [id]);

  // Deferred a tick: `load` sets state immediately, and calling it directly in
  // the effect body is the cascading-render pattern the hooks lint rejects.
  useEffect(() => {
    const timer = setTimeout(() => void load(), 0);
    return () => clearTimeout(timer);
  }, [load]);

  const queue = data?.queue ?? null;
  // The API resolves the neighbours with the same keyset predicate the queue
  // pages with, so J/K keep working past any page boundary and an off-queue
  // video disables both directions instead of jumping to the first queued row.
  const prevId = queue?.prevId ?? null;
  const nextId = queue?.nextId ?? null;

  const transition = useCallback(
    async (action: Action, note?: string) => {
      if (!id || busy) return;
      setBusy(true);
      setActionError(null);
      try {
        const res = await fetch("/api/moderation", {
          method: "PATCH",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ id, status: action, reason: note?.trim() || undefined }),
        });
        if (!res.ok) {
          const body = await res.json().catch(() => ({}));
          setActionError(`Action failed (${res.status}): ${body?.error ?? "unknown error"}`);
          return;
        }
        setConfirm(null);
        setReason("");
        if (nextId) router.replace(`/videos/${nextId}`);
        else await load();
      } catch {
        setActionError("Action failed. Check your connection and try again.");
      } finally {
        setBusy(false);
      }
    },
    [id, busy, nextId, router, load]
  );

  /**
   * Refresh the scorer's columns without touching the row's status.
   *
   * Deliberately separate from the approve/reject/remove transitions: this is
   * not a judgement, and it must stay usable on a video that is already
   * published (rows created before the scorer existed are otherwise scored
   * once and never again). An existing human verdict is preserved server-side,
   * so the note says so instead of pretending the row was re-judged.
   */
  const rescore = useCallback(async () => {
    if (!id || rescoring) return;
    setRescoring(true);
    setRescoreNote(null);
    setActionError(null);
    try {
      const res = await fetch("/api/moderation/rescore", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ id }),
      });
      if (!res.ok) {
        const body = await res.json().catch(() => ({}));
        setActionError(`Re-score failed (${res.status}): ${body?.error ?? "unknown error"}`);
        return;
      }
      const body = await res.json();
      setData((prev) =>
        prev
          ? {
              ...prev,
              video: {
                ...prev.video,
                riskScore: body.riskScore ?? prev.video.riskScore,
                moderationLabels: body.moderationLabels ?? prev.video.moderationLabels,
                moderationReasons: body.moderationReasons ?? prev.video.moderationReasons,
                moderationDecision: body.moderationDecision ?? prev.video.moderationDecision,
                moderatedAt: body.moderatedAt ?? prev.video.moderatedAt,
                status: body.status ?? prev.video.status,
              },
            }
          : prev
      );
      setRescoreNote(
        body.decisionSource === "existing"
          ? "Score refreshed. The existing decision was left intact."
          : body.decisionSource === "status"
          ? "Score refreshed. Recorded the decision this row's status implies."
          : "Score refreshed."
      );
    } catch {
      setActionError("Re-score failed. Check your connection and try again.");
    } finally {
      setRescoring(false);
    }
  }, [id, rescoring]);

  // Keyboard review: A approve, R reject, X remove, J next, K previous.
  useEffect(() => {
    if (!data) return;
    const onKeyDown = (event: KeyboardEvent) => {
      const target = event.target as HTMLElement | null;
      if (
        target &&
        (target.tagName === "INPUT" ||
          target.tagName === "TEXTAREA" ||
          target.isContentEditable ||
          target.tagName === "SELECT")
      ) {
        return;
      }
      if (event.metaKey || event.ctrlKey || event.altKey) return;
      // The shortcuts honour exactly the same gates as the buttons they mirror,
      // otherwise "a" fires a transition the disabled button would have refused
      // (and an unencoded video answers 409).
      const status = data.video.status;
      const key = event.key.toLowerCase();
      if (key === "a") {
        event.preventDefault();
        if (status !== "PUBLISHED" && status !== "REMOVED" && data.playback.ready) {
          void transition("PUBLISHED");
        }
      } else if (key === "r") {
        event.preventDefault();
        if (status !== "REMOVED" && status !== "REJECTED") setConfirm("REJECTED");
      } else if (key === "x") {
        event.preventDefault();
        if (status !== "REMOVED") setConfirm("REMOVED");
      } else if (key === "j" && nextId) {
        event.preventDefault();
        router.push(`/videos/${nextId}`);
      } else if (key === "k" && prevId) {
        event.preventDefault();
        router.push(`/videos/${prevId}`);
      }
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [data, transition, nextId, prevId, router]);

  const labels = useMemo(() => {
    const raw = data?.video.moderationLabels;
    if (Array.isArray(raw)) return raw.filter((label): label is string => typeof label === "string");
    return [];
  }, [data]);

  if (loading) {
    return <p className="text-label text-ink-2">Loading video…</p>;
  }

  if (missing) notFound();

  if (error || !data) {
    return (
      <div>
        <PageHeader
          title="Video review"
          description={error ?? "Video unavailable"}
          back={{ href: "/moderation", label: "Back to queue" }}
        />
        <div className="flex items-center gap-3">
          <Button variant="ghost" size="sm" onClick={() => void load()}>
            Retry
          </Button>
        </div>
      </div>
    );
  }

  const { video, creator, creatorStats, playback, reports, audit } = data;
  const creatorHandle = creator?.username ?? null;
  const isReviewable = video.status === "PENDING" || video.status === "FLAGGED";
  const canApprove = video.status !== "PUBLISHED" && video.status !== "REMOVED";
  const canReject = video.status !== "REMOVED" && video.status !== "REJECTED";
  const canRemove = video.status !== "REMOVED";
  const risk = riskPresentation(video.riskScore, video.moderationDecision);
  const riskTone = risk.level === "low" ? "text-success" : riskToneClass(risk.level);

  return (
    <div>
      <PageHeader
        title={video.title || "Untitled video"}
        description={`${video.status} · uploaded ${formatDates(video.createdAt)}`}
        back={{ href: "/moderation", label: "Back to queue" }}
      >
        <Button
          variant="secondary"
          size="sm"
          disabled={!prevId}
          onClick={() => prevId && router.push(`/videos/${prevId}`)}
        >
          <ChevronLeft size={14} /> Prev
        </Button>
        <Button
          variant="secondary"
          size="sm"
          disabled={!nextId}
          onClick={() => nextId && router.push(`/videos/${nextId}`)}
        >
          Next <ChevronRight size={14} />
        </Button>
      </PageHeader>

      <div className="grid gap-5 lg:grid-cols-[minmax(0,1fr)_360px]">
        <div className="space-y-5">
          <section className="rounded-rmd border border-line bg-surface p-4">
            <VideoPlayer src={playback.hlsUrl} poster={video.thumbnailUrl} />
            {!playback.ready && (
              <p className="mt-3 flex items-center gap-2 rounded-rsm bg-warning/10 px-3 py-2 text-label text-warning">
                <TriangleAlert size={14} /> {playback.reason ?? "Video is not ready to publish yet."}
              </p>
            )}
            {video.description && (
              <p className="mt-3 whitespace-pre-wrap text-label text-ink-2">{video.description}</p>
            )}
            <div className="mt-3 flex flex-wrap items-center gap-3 text-micro text-ink-3">
              <StatusBadge status={video.status.toLowerCase()} />
              {video.category && <span>{video.category}</span>}
              <span>{video.viewCount.toLocaleString()} views</span>
              <span>{video.likeCount.toLocaleString()} likes</span>
              <span>{video.commentCount.toLocaleString()} comments</span>
              <Link
                href={`${MAIN_SITE}/video/${video.id}`}
                target="_blank"
                rel="noreferrer"
                className="inline-flex items-center gap-1 text-accent hover:underline"
              >
                Public page <ExternalLink size={12} />
              </Link>
            </div>
          </section>

          <section className="rounded-rmd border border-line bg-surface p-4">
            <h2 className="pb-3 text-label font-semibold text-ink">Decision</h2>
            <div className="flex flex-wrap gap-2">
              <Button
                size="sm"
                disabled={busy || !canApprove || !playback.ready}
                onClick={() => void transition("PUBLISHED")}
              >
                Approve <kbd className="ml-1 rounded bg-black/20 px-1 text-micro">A</kbd>
              </Button>
              <Button
                variant="secondary"
                size="sm"
                disabled={busy || !canReject}
                onClick={() => setConfirm("REJECTED")}
              >
                Reject <kbd className="ml-1 rounded bg-black/20 px-1 text-micro">R</kbd>
              </Button>
              <Button
                variant="ghost"
                size="sm"
                className="text-error hover:text-error"
                disabled={busy || !canRemove}
                onClick={() => setConfirm("REMOVED")}
              >
                Remove <kbd className="ml-1 rounded bg-black/20 px-1 text-micro">X</kbd>
              </Button>
            </div>
            {confirm && (
              <div className="mt-4 space-y-3 rounded-rsm border border-line bg-black/20 p-3">
                <p className="text-label text-ink-2">
                  {confirm === "REJECTED"
                    ? "Reject this upload. The creator keeps the file and can re-submit after fixing it."
                    : "Remove this video from the platform. This is a takedown."}
                </p>
                <textarea
                  value={reason}
                  onChange={(event) => setReason(event.target.value)}
                  placeholder="Reason shown to the creator (recommended)"
                  rows={3}
                  maxLength={500}
                  className="w-full rounded-rsm border border-line bg-black/30 p-2 text-label text-ink outline-none focus:border-accent"
                />
                <div className="flex gap-2">
                  <Button
                    size="sm"
                    className={confirm === "REMOVED" ? "bg-error text-white hover:brightness-110" : undefined}
                    disabled={busy}
                    onClick={() => void transition(confirm, reason)}
                  >
                    {busy ? "Working…" : confirm === "REJECTED" ? "Confirm reject" : "Confirm remove"}
                  </Button>
                  <Button
                    variant="ghost"
                    size="sm"
                    disabled={busy}
                    onClick={() => {
                      setConfirm(null);
                      setReason("");
                    }}
                  >
                    Cancel
                  </Button>
                </div>
              </div>
            )}
            {actionError && <p className="mt-3 text-label text-error">{actionError}</p>}
            {!isReviewable && (
              <p className="mt-3 text-micro text-ink-3">
                This video is {video.status.toLowerCase()} — it is no longer in the review queue.
              </p>
            )}
          </section>

          <section className="rounded-rmd border border-line bg-surface p-4">
            <h2 className="pb-3 text-label font-semibold text-ink">Reports ({reports.length})</h2>
            {reports.length === 0 ? (
              <p className="text-label text-ink-3">No reports on this video.</p>
            ) : (
              <ul className="space-y-2">
                {reports.map((report) => (
                  <li key={report.id} className="rounded-rsm border border-line bg-black/20 p-3">
                    <div className="flex items-center justify-between gap-2">
                      <p className="text-label font-medium text-ink">{report.reason}</p>
                      <span className="text-micro text-ink-3">{formatDates(report.createdAt)}</span>
                    </div>
                    {report.description && (
                      <p className="pt-1 text-micro text-ink-2">{report.description}</p>
                    )}
                    <p className="pt-1 text-micro text-ink-3">
                      by {report.reporter} · {report.status}
                    </p>
                  </li>
                ))}
              </ul>
            )}
          </section>

          <section className="rounded-rmd border border-line bg-surface p-4">
            <h2 className="pb-3 text-label font-semibold text-ink">Audit trail ({audit.length})</h2>
            {audit.length === 0 ? (
              <p className="text-label text-ink-3">No moderation actions recorded yet.</p>
            ) : (
              <ul className="space-y-2">
                {audit.map((entry) => {
                  const detail = auditDetail(entry.after);
                  return (
                    <li key={entry.id} className="flex items-start justify-between gap-3 text-label">
                      <div className="min-w-0">
                        <p className="truncate text-ink">{entry.action}</p>
                        {detail && <p className="text-micro text-ink-2">{detail}</p>}
                        <p className="text-micro text-ink-3">{entry.admin}</p>
                      </div>
                      <span className="shrink-0 text-micro text-ink-3">{formatDates(entry.createdAt)}</span>
                    </li>
                  );
                })}
              </ul>
            )}
          </section>
        </div>

        <div className="space-y-5">
          <section className="rounded-rmd border border-line bg-surface p-4">
            <div className="flex items-center justify-between">
              <h2 className="text-label font-semibold text-ink">Risk assessment</h2>
              {risk.level === "high" ? (
                <ShieldAlert size={16} className="text-error" />
              ) : risk.scored ? (
                <ShieldCheck size={16} className="text-success" />
              ) : (
                <TriangleAlert size={16} className="text-ink-3" />
              )}
            </div>
            <p className={cn("pt-2 text-title font-bold", riskTone)}>
              {risk.scored ? (
                <>
                  {risk.score}
                  <span className="text-label font-normal text-ink-3">/100</span>
                </>
              ) : (
                risk.label
              )}
            </p>
            <p className="text-micro text-ink-3" title={risk.title}>
              {risk.scored ? (
                <>
                  {video.moderationDecision}
                  {video.moderatedAt ? ` · ${formatDates(video.moderatedAt)}` : ""}
                </>
              ) : (
                UNSCORED_RISK_TITLE
              )}
            </p>
            <div className="flex flex-wrap items-center gap-2 pt-3">
              <Button variant="secondary" size="sm" onClick={() => void rescore()} disabled={rescoring || busy}>
                {rescoring ? "Re-scoring…" : "Re-score"}
              </Button>
              {rescoreNote && <span className="text-micro text-ink-3">{rescoreNote}</span>}
            </div>
            {risk.scored && video.moderationReasons.length > 0 && (
              <ul className="mt-3 space-y-1.5">
                {video.moderationReasons.map((reasonText, index) => (
                  <li key={`${index}-${reasonText}`} className="flex gap-2 text-micro text-ink-2">
                    <TriangleAlert size={12} className="mt-0.5 shrink-0 text-warning" />
                    <span>{reasonText}</span>
                  </li>
                ))}
              </ul>
            )}
            {risk.scored && video.moderationReasons.length === 0 && (
              <p className="mt-3 text-micro text-ink-3">
                No automated signals. The score only orders the queue — a human still approves.
              </p>
            )}
            {labels.length > 0 && (
              <div className="mt-3 flex flex-wrap gap-1.5">
                {labels.map((label) => (
                  <span
                    key={label}
                    className="rounded-full bg-white/8 px-2 py-0.5 text-micro text-ink-2"
                  >
                    {label}
                  </span>
                ))}
              </div>
            )}
            {video.rejectionReason && (
              <p className="mt-3 rounded-rsm bg-error/10 p-2 text-micro text-error">
                Stored reason: {video.rejectionReason}
              </p>
            )}
          </section>

          <section className="rounded-rmd border border-line bg-surface p-4">
            <h2 className="pb-3 text-label font-semibold text-ink">Creator</h2>
            {creator ? (
              <div className="space-y-2 text-label text-ink-2">
                <p className="flex items-center gap-2 font-medium text-ink">
                  {creator.name || creator.username || "Unknown"}
                  {creator.isAdmin && (
                    <span className="rounded-full bg-white/8 px-2 py-0.5 text-micro">admin</span>
                  )}
                  {(creator.plan === "PRO" || creator.plan === "GOLD") && <PriorityBadge />}
                </p>
                {creatorHandle && (
                  <Link
                    href={`${MAIN_SITE}/u/${creatorHandle}`}
                    target="_blank"
                    rel="noreferrer"
                    className="inline-flex items-center gap-1 text-micro text-accent hover:underline"
                  >
                    @{creatorHandle} <ExternalLink size={11} />
                  </Link>
                )}
                <div className="grid grid-cols-2 gap-2 pt-1 text-micro">
                  <span>Role: {creator.role}</span>
                  <span>Plan: {creator.plan}</span>
                  <span>Status: {creator.accountStatus ?? "—"}</span>
                  <span>Joined: {formatDates(creator.createdAt)}</span>
                </div>
                <div className="grid grid-cols-3 gap-2 border-t border-line pt-2 text-micro">
                  <span>{creatorStats.published ?? 0} published</span>
                  <span>{creatorStats.removed ?? 0} removed</span>
                  <span>{creatorStats.rejected ?? 0} rejected</span>
                  <span>{creatorStats.flagged ?? 0} flagged</span>
                  <span>{creatorStats.pending ?? 0} pending</span>
                  <span>{creatorStats.total ?? 0} total</span>
                </div>
              </div>
            ) : (
              <p className="text-label text-ink-3">Creator record missing.</p>
            )}
          </section>

          <section className="rounded-rmd border border-line bg-surface p-4">
            <h2 className="pb-3 text-label font-semibold text-ink">Metadata</h2>
            <dl className="grid grid-cols-2 gap-2 text-micro text-ink-2">
              <div>
                <dt className="text-ink-3">Audience</dt>
                <dd>{video.audience ?? "—"}</dd>
              </div>
              <div>
                <dt className="text-ink-3">Type</dt>
                <dd>{video.contentType ?? "—"}</dd>
              </div>
              <div>
                <dt className="text-ink-3">Price band</dt>
                <dd>{video.priceBand ?? "—"}</dd>
              </div>
              <div>
                <dt className="text-ink-3">Duration</dt>
                <dd>{video.duration ? `${video.duration}s` : "—"}</dd>
              </div>
              <div className="col-span-2">
                <dt className="text-ink-3">Concerns</dt>
                <dd>{video.concerns.length ? video.concerns.join(", ") : "—"}</dd>
              </div>
              <div className="col-span-2">
                <dt className="text-ink-3">Disclosure</dt>
                <dd>{video.disclosure ?? "—"}</dd>
              </div>
              <div className="col-span-2">
                <dt className="text-ink-3">Updated</dt>
                <dd>{formatDates(video.updatedAt)}</dd>
              </div>
            </dl>
          </section>

          <p className="text-micro text-ink-3">
            Shortcuts: A approve · R reject · X remove · J next · K previous
          </p>
        </div>
      </div>
    </div>
  );
}
