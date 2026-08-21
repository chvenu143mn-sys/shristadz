"use client";

import { Eye, Heart, MessageCircle, Plus, Trash2 } from "lucide-react";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { Button } from "@/components/ui/Button";
import { Sheet } from "@/components/ui/Sheet";
import { useToast } from "@/components/ui/Toast";
import { TopBar } from "@/components/ui/TopBar";
import { DiscoveryPath } from "@/components/illustrations";
import { cn } from "@/utils/cn";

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
  const tone =
    status === "PUBLISHED"
      ? "text-success"
      : status === "FAILED"
        ? "text-like"
        : "text-ink-3";
  return (
    <span className={cn("text-caption font-medium", tone)}>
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
    <main className="min-h-[100dvh] bg-bg pb-[calc(76px+env(safe-area-inset-bottom))]">
      <TopBar title="Your videos" showBack onBack={() => router.back()} loading={deleting} />

      {videos.length === 0 ? (
        <div className="flex flex-col items-center px-8 pt-20 text-center">
          <DiscoveryPath variant="upload" size={112} />
          <h2 className="mt-6 text-headline text-ink">No videos yet</h2>
          <p className="mt-2 max-w-[260px] text-body text-ink-2">
            Videos you upload will show up here.
          </p>
          <Button className="mt-6" onClick={() => router.push("/upload")}>
            <Plus size={16} strokeWidth={2} />
            Upload a video
          </Button>
        </div>
      ) : (
        <div className="pt-3">
          <p className="px-4 pb-2 text-caption font-medium text-ink-3">
            {videos.length} {videos.length === 1 ? "video" : "videos"}
          </p>
          <ul className="divide-y divide-line border-y border-line bg-surface">
            {videos.map((video) => (
              <li key={video.id} className="flex items-center gap-3 px-4 py-3">
                <div className="relative h-[84px] w-[47px] shrink-0 overflow-hidden rounded-[8px] bg-surface-3">
                  {video.thumbnailUrl ? (
                    // eslint-disable-next-line @next/next/no-img-element
                    <img
                      src={video.thumbnailUrl}
                      alt=""
                      className="h-full w-full object-cover"
                      loading="lazy"
                    />
                  ) : null}
                </div>
                <div className="min-w-0 flex-1">
                  <p className="truncate text-body text-ink">
                    {video.title || "Untitled video"}
                  </p>
                  <div className="mt-1 flex items-center gap-2">
                    <StatusChip status={video.status} />
                    {video.createdAt && (
                      <span className="text-caption text-ink-3">{formatDate(video.createdAt)}</span>
                    )}
                  </div>
                  <div className="mt-1.5 flex items-center gap-3 text-ink-3">
                    <span className="flex items-center gap-1 text-caption">
                      <Eye size={13} strokeWidth={2} />
                      {countFormat.format(video.viewCount)}
                    </span>
                    <span className="flex items-center gap-1 text-caption">
                      <Heart size={13} strokeWidth={2} />
                      {countFormat.format(video.likeCount)}
                    </span>
                    <span className="flex items-center gap-1 text-caption">
                      <MessageCircle size={13} strokeWidth={2} />
                      {countFormat.format(video.commentCount)}
                    </span>
                  </div>
                </div>
                <button
                  type="button"
                  aria-label={`Delete ${video.title || "video"}`}
                  onClick={() => setPendingDelete(video)}
                  className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full text-ink-3 transition-colors duration-state ease-calm hover:bg-surface-2 hover:text-like active:scale-95"
                >
                  <Trash2 size={18} strokeWidth={1.75} />
                </button>
              </li>
            ))}
          </ul>
        </div>
      )}

      <Sheet
        open={pendingDelete !== null}
        onOpenChange={(open) => !open && !deleting && setPendingDelete(null)}
      >
        <div className="px-6 pb-8 pt-2">
          <div className="flex flex-col items-center text-center">
            <h3 className="text-headline text-ink">Delete this video?</h3>
            <p className="mt-2 text-body text-ink-2">
              This can&rsquo;t be undone. Views, likes, and comments will be gone.
            </p>
          </div>
          <div className="mt-6 flex gap-3">
            <Button
              variant="secondary"
              fullWidth
              disabled={deleting}
              onClick={() => setPendingDelete(null)}
            >
              Cancel
            </Button>
            <Button variant="destructive" fullWidth loading={deleting} onClick={confirmDelete}>
              Delete
            </Button>
          </div>
        </div>
      </Sheet>
    </main>
  );
}
