"use client";

import { useState } from "react";
import Link from "next/link";
import type { ProductDetail } from "@/features/products/productDetail";
import { Eye, Heart, MessageCircle } from "lucide-react";
import { OptimizedImage } from "@/components/ui/OptimizedImage";
import { Avatar } from "@/components/ui/Avatar";
import { VerifiedBadge } from "@/components/ui/Badge";
import { formatCount } from "@/utils/format";

type ProductVideoVideo = ProductDetail["video"];
type ProductVideoCreator = ProductDetail["creator"];

type ProductVideoProps = {
  video: ProductVideoVideo;
  creator: ProductVideoCreator;
  following: boolean;
  toggle: (name?: string) => Promise<void>;
  isOwn: boolean;
  busy: boolean;
};

function formatDuration(totalSeconds: number): string {
  const m = Math.floor(totalSeconds / 60);
  const s = Math.floor(totalSeconds % 60);
  return `${m}:${s.toString().padStart(2, "0")}`;
}

export function ProductVideo({ video, creator, following, toggle, isOwn, busy }: ProductVideoProps) {
  const [titleExpanded, setTitleExpanded] = useState(false);
  const titleNeedsToggle = (video?.title.length ?? 0) > 72;

  return (
    <>
      {video && (
        <div className="pd-video-card">
          <Link href={`/video/${video.id}`} className="pd-video-link">
            {video.thumbnailUrl && (
              <div className="pd-video-thumb">
                <OptimizedImage src={video.thumbnailUrl} alt="" aspectRatio="16/9" />
              </div>
            )}
            <div className="pd-video-meta">
              <p className={titleNeedsToggle ? `pd-video-title ${titleExpanded ? "pd-video-title--expanded" : "pd-video-title--clamped"}` : "pd-video-title"}>{video.title}</p>
              <div className="pd-video-stats">
                {video.duration != null && <span>{formatDuration(video.duration)}</span>}
                <span>
                  <Eye size={12} strokeWidth={1.75} />
                  {formatCount(video.viewCount)}
                </span>
                <span>
                  <Heart size={12} strokeWidth={1.75} />
                  {formatCount(video.likeCount)}
                </span>
                <span>
                  <MessageCircle size={12} strokeWidth={1.75} />
                  {formatCount(video.commentCount)}
                </span>
              </div>
            </div>
          </Link>
          {titleNeedsToggle && (
            <button
              type="button"
              className="pd-text-toggle pd-video-title-toggle"
              aria-expanded={titleExpanded}
              aria-label={titleExpanded ? "Collapse video title" : "Show full video title"}
              onClick={() => setTitleExpanded((expanded) => !expanded)}
            >
              {titleExpanded ? "Less" : "More"}
            </button>
          )}
        </div>
      )}

      {creator && (
        <div className="pd-creator-row">
          <Avatar src={creator.image ?? undefined} alt={creator.displayName ?? creator.username} size={40} />
          <div className="pd-creator-main">
            <span className="pd-creator-name">
              {creator.displayName ?? creator.username}
              {creator.isVerified && <VerifiedBadge size={14} />}
            </span>
            <span className="pd-creator-handle">
              @{creator.username} · <span style={{ fontVariantNumeric: "tabular-nums" }}>{formatCount(creator.followerCount)}</span> followers
            </span>
          </div>
          {!isOwn && (
            <button
              type="button"
              onClick={() => toggle(creator.displayName ?? creator.username)}
              aria-pressed={following}
              disabled={busy}
              className={`pd-btn-follow ${following ? "pd-btn-follow--following" : "pd-btn-follow--primary"}`}
            >
              {following ? "Following" : "Follow"}
            </button>
          )}
        </div>
      )}
    </>
  );
}
