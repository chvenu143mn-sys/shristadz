"use client";

import { BarChart3, ChevronLeft, Clapperboard, Eye, Heart, MessageCircle, Plus, Trash2, Upload } from "lucide-react";
import { useRouter } from "next/navigation";
import { useBack } from "@/hooks/useBack";
import { useCallback, useEffect, useRef, useState } from "react";
import { Sheet } from "@/lib/ui/Sheet";
import { useToast } from "@/lib/ui/Toast";
import { useLiveTable, useOnLive, useThrottledLive } from "@/lib/realtime";
import { useContent } from "@/lib/use-content";

import "@/features/settings/settings.css";

export type MediaVideo = {
  id: string;
  title: string;
  thumbnailUrl: string | null;
  status: string;
  duration: number | null;
  viewCount: number;
  likeCount: number;
  commentCount: number;
  createdAt: string | null;
};

type Props = {
  videos: MediaVideo[];
  userId: string;
};

const countFormat = new Intl.NumberFormat("en", { notation: "compact" });

function formatDate(iso: string | null): string {
  if (!iso) return "";
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return "";
  return date.toLocaleDateString("en-US", { month: "short", day: "numeric", year: "numeric" });
}

const STATUS_LABELS: Record<string, string> = {
  PUBLISHED: "Published",
  PENDING: "Processing",
  ENCODING: "Processing",
  DRAFT: "Draft",
  FAILED: "Failed",
};

function StatusChip({ status }: { status: string }) {
  const color =
    status === "PUBLISHED"
      ? "var(--st-success)"
      : status === "FAILED"
        ? "var(--st-error)"
        : "var(--st-ink-3)";
  return (
    <span style={{ fontSize: 12, fontWeight: 500, color }}>
      {STATUS_LABELS[status] ?? status}
    </span>
  );
}

export function MediaSettingsClient({ videos: initial, userId }: Props) {
  const router = useRouter();
  const goBack = useBack("/settings");
  const { toast } = useToast();
  const { entries: t } = useContent({
    "media.your_videos": "Your videos",
    "media.empty_title": "No videos yet",
    "media.empty_sub": "Videos you upload will show up here.",
    "media.upload_cta": "Upload a video",
    "media.count_one": "video",
    "media.count_other": "videos",
  });
  const [videos, setVideos] = useState(initial);
  const [pendingDelete, setPendingDelete] = useState<MediaVideo | null>(null);
  const [deleting, setDeleting] = useState(false);

  const refetchAbort = useRef<AbortController | null>(null);

  // Own-video changes (encoding finished, moderation decision, new upload
  // from another device) refresh this list live.
  const refetch = useCallback(async () => {
    refetchAbort.current?.abort();
    const controller = new AbortController();
    refetchAbort.current = controller;
    try {
      const res = await fetch("/api/me/videos", { cache: "no-store", signal: controller.signal });
      if (controller.signal.aborted) return;
      if (!res.ok) return;
      const json = await res.json();
      if (controller.signal.aborted) return;
      const items = (json?.videos ?? []) as Record<string, unknown>[];
      setVideos(
        items.map((item) => ({
          id: String(item.id ?? ""),
          title: typeof item.title === "string" ? item.title : "",
          thumbnailUrl: typeof item.thumbnailUrl === "string" ? item.thumbnailUrl : null,
          status: typeof item.status === "string" ? item.status : "PENDING",
          duration: typeof item.duration === "number" ? item.duration : null,
          viewCount: typeof item.viewCount === "number" ? item.viewCount : 0,
          likeCount: typeof item.likeCount === "number" ? item.likeCount : 0,
          commentCount: typeof item.commentCount === "number" ? item.commentCount : 0,
          createdAt: typeof item.createdAt === "string" ? item.createdAt : null,
        }))
      );
    } catch {
      // This refetch is also driven by a realtime event, so a failure must not reject into the subscription handler; the previous rows stay.
    }
  }, []);

  const throttledRefetch = useThrottledLive(refetch, 15_000);

  useEffect(() => () => refetchAbort.current?.abort(), []);

  useLiveTable({
    table: "Video",
    event: "*",
    filter: `creatorId=eq.${userId}`,
    onEvent: ({ eventType }) => {
      if (eventType === "INSERT") toast("New video added to your library");
      throttledRefetch();
    },
  });

  useOnLive(() => throttledRefetch());

  const confirmDelete = async () => {
    if (!pendingDelete) return;
    const video = pendingDelete;
    setDeleting(true);
    try {
      const res = await fetch(`/api/videos/${video.id}`, { method: "DELETE" });
      if (!res.ok) throw new Error("delete failed");
      setVideos((prev) => prev.filter((v) => v.id !== video.id));
      toast("Video deleted");
      setPendingDelete(null);
    } catch {
      toast("Couldn't delete  -  try again");
    } finally {
      setDeleting(false);
    }
  };

  return (
    <div className="st-root">
      <header className="st-topbar">
        <div className="st-topbar-left">
          <button type="button" aria-label="Back" onClick={() => goBack()} className="st-backbtn">
            <ChevronLeft size={22} strokeWidth={2} />
          </button>
          <h1 className="st-topbar-title">{t["media.your_videos"]}</h1>
        </div>
        {deleting && <span className="st-topbar-count">Deleting…</span>}
      </header>

      {videos.length === 0 ? (
        <div className="st-empty" style={{ paddingTop: 80 }}>
          <Clapperboard size={40} strokeWidth={1.5} aria-hidden="true" className="text-ink-3" />
          <h2 className="st-emptyTitle" style={{ marginTop: 24 }}>
            {t["media.empty_title"]}
          </h2>
          <p className="st-emptySub">{t["media.empty_sub"]}</p>
          <button type="button" className="st-btn st-btn--primary" style={{ marginTop: 24 }} onClick={() => router.push("/upload")}>
            <Plus size={16} strokeWidth={2} />
            {t["media.upload_cta"]}
          </button>
        </div>
      ) : (
        <div className="st-shell" style={{ padding: 0, paddingTop: 12 }}>
          <p className="st-section-head">
            {videos.length} {videos.length === 1 ? t["media.count_one"] : t["media.count_other"]}
          </p>
          <div className="st-list" style={{ marginTop: 6 }}>
            {videos.map((video) => (
              <div key={video.id} className="st-mediaRow">
                <div className="st-mediaThumb">
                  {video.thumbnailUrl ? (
                    // eslint-disable-next-line @next/next/no-img-element
                    <img src={video.thumbnailUrl} alt="" loading="lazy" />
                  ) : null}
                </div>
                <div className="st-mediaBody">
                  <p className="st-mediaTitle">{video.title || "Untitled video"}</p>
                  <div style={{ display: "flex", alignItems: "center", gap: 8, marginTop: 2 }}>
                    <StatusChip status={video.status} />
                    {video.createdAt && <span className="st-help" style={{ fontSize: 12 }}>{formatDate(video.createdAt)}</span>}
                  </div>
                  <div className="st-mediaStats">
                    <span className="st-mediaStat">
                      <Eye size={13} strokeWidth={2} />
                      {countFormat.format(video.viewCount)}
                    </span>
                    <span className="st-mediaStat">
                      <Heart size={13} strokeWidth={2} />
                      {countFormat.format(video.likeCount)}
                    </span>
                    <span className="st-mediaStat">
                      <MessageCircle size={13} strokeWidth={2} />
                      {countFormat.format(video.commentCount)}
                    </span>
                  </div>
                </div>
                <button
                  type="button"
                  aria-label={`View analytics for ${video.title || "video"}`}
                  onClick={() => router.push(`/settings/media/${video.id}/analytics`)}
                  className="st-iconBtn"
                >
                  <BarChart3 size={18} strokeWidth={1.75} />
                </button>
                <button
                  type="button"
                  aria-label={`Delete ${video.title || "video"}`}
                  onClick={() => setPendingDelete(video)}
                  className="st-iconBtn st-iconBtn--danger"
                >
                  <Trash2 size={18} strokeWidth={1.75} />
                </button>
              </div>
            ))}
          </div>
        </div>
      )}

      <Sheet open={pendingDelete !== null} onOpenChange={(open) => !open && !deleting && setPendingDelete(null)}>
        <div className="st-sheetBody">
          <div style={{ display: "flex", flexDirection: "column", alignItems: "center", textAlign: "center" }}>
            <h3 className="st-sheetTitle">Delete this video?</h3>
            <p className="st-sheetText">This can&rsquo;t be undone. Views, likes, and comments will be gone.</p>
          </div>
          <div className="st-sheetActions">
            <button
              type="button"
              className="st-btn st-btn--secondary st-btn--full"
              disabled={deleting}
              onClick={() => setPendingDelete(null)}
            >
              Cancel
            </button>
            <button type="button" className="st-btn st-btn--destructive st-btn--full" disabled={deleting} onClick={confirmDelete}>
              {deleting ? "Deleting…" : "Delete"}
            </button>
          </div>
        </div>
      </Sheet>
    </div>
  );
}
