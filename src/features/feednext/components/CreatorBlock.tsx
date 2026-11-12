"use client";

import { useState } from "react";
import Link from "next/link";
import { BadgeCheck, BarChart3, ChevronRight } from "lucide-react";
import { formatCount } from "@/utils/format";
import type { FeedVideo } from "@/types/feed";
import type { CreatorInteractionState } from "../interactions";
import { HashtagText } from "@/components/HashtagText";

type CreatorBlockProps = {
  video: FeedVideo;
  creatorState: CreatorInteractionState;
  viewerId: string | null;
  followIsPrimary: boolean;
  onToggleFollow: () => void;
  style?: React.CSSProperties;
};

export function CreatorBlock({
  video,
  creatorState,
  viewerId,
  followIsPrimary,
  onToggleFollow,
  style,
}: CreatorBlockProps) {
  const creator = video.creator;
  const name = creator.displayName || creator.name || creator.username;
  const isOwn = viewerId === creator.id;
  const clicks = video.products.reduce((sum, p) => sum + (p.clickCount ?? 0), 0);
  const showDescription = video.description && video.description.trim() !== video.title.trim();
  const [copyExpanded, setCopyExpanded] = useState(false);
  const copyNeedsToggle = `${video.title} ${showDescription ? video.description : ""}`.length > 130;

  return (
    <div className="fn-content" style={style}>
      {isOwn && (
        <Link
          href={`/settings/media/${video.id}/analytics`}
          className="fn-creator-insight-pill"
          aria-label={`View analytics for ${video.title || "this video"}`}
        >
          <BarChart3 size={13} strokeWidth={2} aria-hidden />
          <span>
            {formatCount(video.viewCount)} views · {formatCount(clicks)} store{" "}
            {clicks === 1 ? "click" : "clicks"}
          </span>
          <ChevronRight size={13} strokeWidth={2} aria-hidden />
        </Link>
      )}
      <div className="fn-creator-row">
        <Link
          href={`/u/${creator.username}`}
          className="fn-creator-link"
          aria-label={`View ${name}'s profile`}
        >
          {creator.image ? (
            // eslint-disable-next-line @next/next/no-img-element
            <img loading="lazy" decoding="async" src={creator.image} alt="" className="fn-avatar" width={36} height={36} />
          ) : (
            <span className="fn-avatar fn-avatar-fallback" style={{ width: 36, height: 36, fontSize: 13 }}>
              {name.charAt(0).toUpperCase()}
            </span>
          )}
        </Link>
        <Link href={`/u/${creator.username}`} className="fn-creator-link" style={{ minWidth: 0, flexDirection: "column", alignItems: "flex-start", gap: 1 }}>
          <span style={{ display: "flex", alignItems: "center", gap: 4 }}>
            <span className="fn-creator-name">{name}</span>
            {creator.isVerified && (
              <BadgeCheck size={13} strokeWidth={2} className="fn-verified" aria-label="Verified" />
            )}
          </span>
          <span style={{ fontSize: 12.5, color: "rgba(255,255,255,.62)", lineHeight: 1, fontWeight: 500 }}>@{creator.username}</span>
        </Link>
        {!isOwn && (
          <button
            type="button"
            onClick={onToggleFollow}
            className={
              creatorState.following
                ? "fn-follow-btn following"
                : followIsPrimary
                  ? "fn-follow-btn primary"
                  : "fn-follow-btn neutral"
            }
            aria-label={creatorState.following ? `Following ${name}  -  tap to unfollow` : `Follow ${name}`}
            aria-pressed={creatorState.following}
          >
            {creatorState.following ? "Following" : "Follow"}
          </button>
        )}
      </div>
      {(video.title || showDescription) && (
        <div
          data-testid="feed-copy-well"
          className={`fn-copy-well ${copyExpanded ? "fn-copy-well--expanded" : "fn-copy-well--clamped"}`}
        >
          {video.title && (
            <p className={copyExpanded ? "fn-title fn-title--expanded" : "fn-title"}>
              <HashtagText text={video.title} />
            </p>
          )}
          {showDescription && (
            <p className={copyExpanded ? "fn-desc fn-desc--expanded" : "fn-desc"}>
              <HashtagText text={video.description} />
            </p>
          )}
        </div>
      )}
      {copyNeedsToggle && (
        <button
          type="button"
          className="fn-copy-toggle"
          aria-expanded={copyExpanded}
          aria-label={copyExpanded ? "Collapse video text" : "Show full video text"}
          onClick={() => setCopyExpanded((expanded) => !expanded)}
        >
          {copyExpanded ? "Less" : "More"}
        </button>
      )}
      {video.category && (
        <div className="fn-chip-row">
          <span className="fn-chip">{video.category}</span>
        </div>
      )}
    </div>
  );
}
