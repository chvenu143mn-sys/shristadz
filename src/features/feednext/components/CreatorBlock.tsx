"use client";

import Link from "next/link";
import { BadgeCheck } from "lucide-react";
import type { FeedVideo } from "@/features/feed/FeedDataSource";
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
  const showDescription = video.description && video.description.trim() !== video.title.trim();

  return (
    <div className="fn-content" style={style}>
      <div className="fn-creator-row">
        <Link
          href={`/u/${creator.username}`}
          className="fn-creator-link"
          aria-label={`View ${name}'s profile`}
        >
          {creator.image ? (
            // eslint-disable-next-line @next/next/no-img-element
            <img src={creator.image} alt="" className="fn-avatar" width={40} height={40} />
          ) : (
            <span className="fn-avatar fn-avatar-fallback" style={{ width: 40, height: 40, fontSize: 15 }}>
              {name.charAt(0).toUpperCase()}
            </span>
          )}
        </Link>
        <Link href={`/u/${creator.username}`} className="fn-creator-link" style={{ minWidth: 0 }}>
          <span className="fn-creator-name">{name}</span>
          {creator.isVerified && (
            <BadgeCheck size={15} strokeWidth={2} className="fn-verified" aria-label="Verified" />
          )}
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
            aria-pressed={creatorState.following}
          >
            {creatorState.following ? "Following" : "Follow"}
          </button>
        )}
      </div>
      {video.title && (
        <p className="fn-title">
          <HashtagText text={video.title} />
        </p>
      )}
      {showDescription && (
        <p className="fn-desc">
          <HashtagText text={video.description} />
        </p>
      )}
      {video.category && (
        <div className="fn-chip-row">
          <span className="fn-chip">{video.category}</span>
        </div>
      )}
    </div>
  );
}
