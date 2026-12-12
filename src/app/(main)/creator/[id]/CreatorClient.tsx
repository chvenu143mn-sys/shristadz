"use client";

import { useRouter } from "next/navigation";
import { useBack } from "@/hooks/useBack";
import { ArrowUpRight, BadgeCheck, Clapperboard, FileQuestion, Grid3x3, Heart, Share2 } from "lucide-react";
import type { Creator, VideoPost } from "@/types";
import { formatCount } from "@/utils/format";
import { useShare } from "@/hooks/useShare";
import { useFollow } from "@/hooks/useFollow";
import { userShareUrl } from "@/lib/share";
import { useToast } from "@/lib/ui/Toast";
import { Avatar } from "@/lib/ui/Avatar";
import { OptimizedImage } from "@/lib/ui/OptimizedImage";
import { optimizedImageUrl } from "@/lib/image";
import { VerifiedBadge } from "@/lib/ui/Badge";
import { openExternalUrl } from "@/lib/external-link";
import { useContent } from "@/lib/use-content";
import "@/features/creator/creator.css";

export default function CreatorProfilePage({
  creator,
  videos,
  viewerId,
  initialFollowing,
}: {
  creator: Creator | null;
  videos: VideoPost[];
  viewerId: string | null;
  initialFollowing: boolean;
}) {
  const router = useRouter();
  const { entries: t } = useContent({
    "states.creator_empty_title": "No videos yet",
    "states.creator_empty_sub": "Check back soon.",
    "states.creator_back_feed": "Back to feed",
  });
  const goBack = useBack();
  const share = useShare();
  const { toast } = useToast();
  const { following, toggle, isOwn, busy } = useFollow(creator?.id, {
    initial: initialFollowing,
    viewerId,
  });

  if (!creator) {
    return (
      <div className="cr-root">
        <div className="cr-notfound">
          <FileQuestion size={40} strokeWidth={1.5} aria-hidden="true" />
          <p className="cr-notfound-title">Creator not found</p>
          <button type="button" onClick={goBack} className="cr-notfound-btn">
            Go back
          </button>
        </div>
      </div>
    );
  }

  const cover = videos.slice(0, 3);

  return (
    <div className="cr-root">
      <header className="cr-topbar">
        <div className="cr-topbar-left">
          <button type="button" onClick={goBack} className="cr-backbtn" aria-label="Back">
            <svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
              <path d="M15 18l-6-6 6-6" />
            </svg>
          </button>
          <span className="cr-topbar-title">{creator.displayName}</span>
        </div>
        <button
          type="button"
          aria-label="Share"
          onClick={() => share({ title: `${creator.displayName} on Getnayi`, url: userShareUrl(creator.username) })}
          className="cr-iconbtn"
        >
          <Share2 size={18} strokeWidth={1.75} />
        </button>
      </header>

      {cover.length > 0 && (
        <div className="cr-cover">
          {cover.map((v) => (
            <button
              key={v.id}
              type="button"
              onClick={() => router.push(`/feed?v=${v.id}`)}
              className="cr-cover-poster"
              aria-label={v.caption || "Video"}
            >
              <OptimizedImage src={optimizedImageUrl(v.posterUrl, { width: 320 })} alt="" width={320} />
            </button>
          ))}
        </div>
      )}

      <section className="cr-head">
        <div className="cr-avatar-wrap">
          {creator.avatarUrl ? (
            <Avatar src={creator.avatarUrl} alt={creator.displayName} size={76} className="cr-avatar" />
          ) : (
            <span className="cr-avatar-fallback">{creator.displayName.slice(0, 1).toUpperCase()}</span>
          )}
        </div>

        <h1 className="cr-name">
          <span className="cr-name-text">{creator.displayName}</span>
          {creator.verified && <VerifiedBadge size={15} />}
        </h1>

        <span className="cr-flag">
          <BadgeCheck aria-hidden="true" />
          {creator.verified ? "Creator · verified" : "Creator"}
        </span>

        <p className="cr-handle">@{creator.username}</p>

        {creator.bio && <p className="cr-bio">{creator.bio}</p>}

        <div className="cr-stats">
          <div className="cr-stat">
            <b>{creator.postCount ?? videos.length}</b>
            <span>Videos</span>
          </div>
          <div className="cr-stat">
            <b>{formatCount(Number(creator.followers) || 0)}</b>
            <span>Followers</span>
          </div>
          <div className="cr-stat">
            <b>{formatCount(Number(creator.following) || 0)}</b>
            <span>Following</span>
          </div>
        </div>

        {!isOwn && (
          <div className="cr-actions">
            <button
              type="button"
              onClick={() => toggle(creator.displayName)}
              aria-pressed={following}
              disabled={busy}
              className={`cr-btn-follow ${following ? "cr-btn-follow--following" : "cr-btn-follow--primary"}`}
            >
              {following ? "Following" : "Follow"}
            </button>
          </div>
        )}

        {creator.socialLinks.length > 0 && (
          <div className="cr-socials">
            {creator.socialLinks.map((link) => (
              <button
                key={link.label}
                type="button"
                onClick={() => {
                  openExternalUrl(link.url);
                  toast(`Opening ${link.label}`);
                }}
                className="cr-social-link"
              >
                {link.label}
                <ArrowUpRight size={13} strokeWidth={1.75} aria-hidden="true" />
              </button>
            ))}
          </div>
        )}
      </section>

      <div className="cr-tabs">
        <span className="cr-tab is-on">
          <Grid3x3 aria-hidden="true" />
          Videos
        </span>
      </div>

      {videos.length > 0 ? (
        <div className="cr-grid">
          {videos.map((v) => (
            <button key={v.id} type="button" onClick={() => router.push(`/feed?v=${v.id}`)} className="cr-tile">
              <span className="cr-tile-poster">
                <OptimizedImage src={optimizedImageUrl(v.posterUrl, { width: 320 })} alt="" width={320} />
              </span>
              <span className="cr-tile-scrim">
                <Heart size={11} strokeWidth={2} fill="currentColor" aria-hidden="true" />
                {formatCount(v.likes)}
              </span>
            </button>
          ))}
        </div>
      ) : (
        <div className="cr-empty">
          <Clapperboard size={40} strokeWidth={1.5} aria-hidden="true" />
          <p className="cr-empty-title">{t["states.creator_empty_title"]}</p>
          <p className="cr-empty-sub">{t["states.creator_empty_sub"]}</p>
          <button type="button" className="cr-empty-btn" onClick={() => router.push("/feed")}>
            {t["states.creator_back_feed"]}
          </button>
        </div>
      )}
    </div>
  );
}
