"use client";

import { BarChart3, Eye, Heart, MessageCircle, Plus, Trash2, ChevronLeft, Upload } from "lucide-react";
import { DiscoveryPath } from "@/components/illustrations/DiscoveryPath";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { Sheet } from "@/components/ui/Sheet";
import { useToast } from "@/components/ui/Toast";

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

export function MediaSettingsClient({ videos: initial }: Props) {
  const router = useRouter();
  const { toast } = useToast();
  const [videos, setVideos] = useState(initial);
  const [pendingDelete, setPendingDelete] = useState<MediaVideo | null>(null);
  const [deleting, setDeleting] = useState(false);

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
      toast("Couldn't delete — try again");
    } finally {
      setDeleting(false);
    }
  };

  return (
    <div className="st-root">
      <header className="st-topbar">
        <div className="st-topbar-left">
          <button type="button" aria-label="Back" onClick={() => router.back()} className="st-backbtn">
            <ChevronLeft size={20} strokeWidth={2} />
          </button>
          <h1 className="st-topbar-title">Your videos</h1>
        </div>
        {deleting && <span className="st-topbar-count">Deleting…</span>}
      </header>

      {videos.length === 0 ? (
        <div className="st-empty" style={{ paddingTop: 80 }}>
          <DiscoveryPath size={96} variant="upload" animate={false} />
          <h2 className="st-emptyTitle" style={{ marginTop: 24 }}>
            No videos yet
          </h2>
          <p className="st-emptySub">Videos you upload will show up here.</p>
          <button type="button" className="st-btn st-btn--primary" style={{ marginTop: 24 }} onClick={() => router.push("/upload")}>
            <Plus size={16} strokeWidth={2} />
            Upload a video
          </button>
        </div>
      ) : (
        <div className="st-shell" style={{ padding: 0, paddingTop: 12 }}>
          <p className="st-section-head">
            {videos.length} {videos.length === 1 ? "video" : "videos"}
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
