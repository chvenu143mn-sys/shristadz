"use client";
import { Bookmark, Heart, Video } from "lucide-react";
import { useRouter } from "next/navigation";
import { OptimizedImage } from "@/lib/ui/OptimizedImage";
import { formatCount } from "@/utils/format";
import type { VideoPost } from "@/types";

type ProfileGridProps = {
  activeVideos: VideoPost[];
  tab: "posts" | "liked" | "saved";
  onOpenVideo: (id: string) => void;
  /** Canonical creator capability. Gates the posts-tab upload CTA. */
  canUpload: boolean;
};

const EMPTY_COPY: Record<ProfileGridProps["tab"], { Icon: typeof Video; title: string; sub: string; cta: string; href: string }> = {
  posts: { Icon: Video, title: "No reviews yet", sub: "Share your first product review and it will show up here.", cta: "Create a review", href: "/upload" },
  liked: { Icon: Heart, title: "No liked videos", sub: "Tap the heart on any video and it will show up here.", cta: "Discover videos", href: "/discover" },
  saved: { Icon: Bookmark, title: "Nothing saved", sub: "Save videos to find them here later.", cta: "Discover videos", href: "/discover" },
};

// A viewer who cannot upload has no "Create a review" action to take  -  the
// upload route would redirect them to /become-creator. Point them at content
// instead of at a dead end.
const NO_UPLOAD_POSTS_COPY = {
  Icon: Video,
  title: "No reviews yet",
  sub: "Follow creators to see their product reviews here.",
  cta: "Discover videos",
  href: "/discover",
};

export function ProfileGrid({ activeVideos, tab, onOpenVideo, canUpload }: ProfileGridProps) {
  const router = useRouter();
  if (activeVideos.length > 0) {
    return (
      <div className="pf-grid">
        {activeVideos.map((v) => (
          <button key={v.id} type="button" className="pf-card" aria-label="Open video" onClick={() => onOpenVideo(v.id)}>
            <OptimizedImage
              src={v.posterUrl}
              alt=""
              width={240}
              height={320}
              className="h-full w-full object-cover"
            />
            {typeof v.likes === "number" && v.likes > 0 && (
              <span className="pf-cardScrim">
                <Heart size={11} strokeWidth={2} fill="currentColor" style={{ color: "var(--pf-like)" }} />
                {formatCount(v.likes)}
              </span>
            )}
          </button>
        ))}
      </div>
    );
  }
  const empty = tab === "posts" && !canUpload ? NO_UPLOAD_POSTS_COPY : EMPTY_COPY[tab];
  const EmptyIcon = empty.Icon;
  return (
    <div className="pf-empty">
      <span className="pf-emptyIcon" aria-hidden>
        <EmptyIcon size={24} strokeWidth={1.75} />
      </span>
      <p className="pf-emptyTitle">{empty.title}</p>
      <p className="pf-emptySub">{empty.sub}</p>
      <button type="button" className="pf-emptyCta" onClick={() => router.push(empty.href)}>
        {empty.cta}
      </button>
    </div>
  );
}
