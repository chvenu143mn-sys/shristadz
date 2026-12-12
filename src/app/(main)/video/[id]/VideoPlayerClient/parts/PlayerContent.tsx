"use client";

import Link from "next/link";
import { ArrowUpRight, Bookmark, Heart, MessageCircle } from "lucide-react";
import { Avatar } from "@/lib/ui/Avatar";
import { VerifiedBadge } from "@/lib/ui/Badge";
import { OptimizedImage } from "@/lib/ui/OptimizedImage";
import { HashtagText } from "@/components/HashtagText";
import { formatCount, formatPrice, timeAgo } from "@/utils/format";
import type { EngagementComment } from "@/hooks/useComments";
import type { SocialProof } from "../../VideoPlayerPageClient";
import type { VideoPost } from "@/types";

type PlayerContentProps = {
  post: VideoPost;
  socialProof?: SocialProof | null;
  likeCount: number;
  isLiked: boolean;
  isSaved: boolean;
  following: boolean;
  followBusy: boolean;
  isOwnCreator: boolean;
  onFollow: () => void;
  onLike: () => void;
  onSave: () => void;
  onProduct?: () => void;
  commentsHref: string;
  commentTotal: number;
  preview: EngagementComment[];
};

export function PlayerContent({
  post,
  socialProof,
  likeCount,
  isLiked,
  isSaved,
  following,
  followBusy,
  isOwnCreator,
  onFollow,
  onLike,
  onSave,
  onProduct,
  commentsHref,
  commentTotal,
  preview,
}: PlayerContentProps) {
  const tags = post.product.tags.slice(0, 2);
  const creatorHref = `/u/${post.creator.username}`;

  return (
    <div className="vp-body">
      <div className="vp-by">
        <Link href={creatorHref} className="vp-by__who">
          <span className="vp-by__ava">
            <Avatar src={post.creator.avatarUrl} alt={post.creator.displayName} size={64} />
          </span>
          <span className="vp-by__id">
            <b>
              {post.creator.displayName}
              {post.creator.verified && <VerifiedBadge size={14} />}
            </b>
            <span>
              @{post.creator.username} · {timeAgo(post.createdAt)}
            </span>
          </span>
        </Link>
        {!isOwnCreator && (
          <button
            type="button"
            onClick={onFollow}
            disabled={followBusy}
            aria-pressed={following}
            className={`vp-follow${following ? " is-on" : ""}`}
          >
            {following ? "Following" : "Follow"}
          </button>
        )}
      </div>

      {post.caption && (
        <p className="vp-cap">
          <HashtagText text={post.caption} />
        </p>
      )}

      {socialProof && socialProof.weeklyViewers > 0 && (
        <p className="vp-proof">
          <strong>{formatCount(socialProof.weeklyViewers)}</strong> people watched this week
          {socialProof.weeklyStoreClicks > 0 && (
            <>
              {" · "}
              <strong>{formatCount(socialProof.weeklyStoreClicks)}</strong> checked the price
            </>
          )}
        </p>
      )}

      {(post.category || tags.length > 0) && (
        <div className="vp-tags">
          {post.category && (
            <Link href={`/category/${post.category}`} className="vp-hash">
              #{post.category}
            </Link>
          )}
          {tags.map((tag) => (
            <Link key={tag} href={`/h/${encodeURIComponent(tag)}`} className="vp-hash">
              #{tag}
            </Link>
          ))}
        </div>
      )}

      <div className="vp-acts">
        <button
          type="button"
          onClick={onLike}
          aria-pressed={isLiked}
          aria-label={isLiked ? "Unlike" : "Like"}
          className={`vp-act${isLiked ? " is-liked" : ""}`}
        >
          <Heart aria-hidden />
          <b>{formatCount(likeCount)}</b>
        </button>

        <Link href={commentsHref} className="vp-act" aria-label="Comments">
          <MessageCircle aria-hidden />
          <b>{formatCount(commentTotal)}</b>
        </Link>

        <button
          type="button"
          onClick={onSave}
          aria-pressed={isSaved}
          aria-label={isSaved ? "Remove from saved" : "Save"}
          className={`vp-act${isSaved ? " is-on" : ""}`}
        >
          <Bookmark aria-hidden />
          <b>{formatCount(post.saves)}</b>
        </button>

        {post.music && <span className="vp-act vp-act--sound">{post.music}</span>}
      </div>

      {onProduct && post.product.id && (
        <button type="button" onClick={onProduct} className="vp-prod">
          <span className="vp-prod__img">
            <OptimizedImage src={post.product.imageUrl} alt="" width={58} height={58} />
          </span>
          <span className="vp-prod__id">
            <span className="vp-prod__brand">{post.product.brand}</span>
            <b>{post.product.title}</b>
            <span className="vp-prod__price">{formatPrice(post.product.price)}</span>
          </span>
          <span className="vp-prod__go">
            <ArrowUpRight aria-hidden />
          </span>
        </button>
      )}

      {post.product.goodFor && (
        <div className="vp-note">
          <b>Good for</b>
          <p>{post.product.goodFor}</p>
        </div>
      )}

      <section className="vp-comments">
        <div className="vp-comments__h">
          <h2>Comments</h2>
          <Link href={commentsHref} className="vp-comments__all">
            All {formatCount(commentTotal)}
          </Link>
        </div>

        {preview.map((cm) => (
          <div className="vp-cm" key={cm.id}>
            <Avatar
              src={cm.user.image ?? undefined}
              alt={cm.user.name ?? cm.user.username ?? "Commenter"}
              size={28}
            />
            <span className="vp-cm__body">
              <span className="vp-cm__who">
                @{cm.user.username ?? "user"} <i>{timeAgo(cm.createdAt)}</i>
              </span>
              <p>{cm.text}</p>
              {typeof cm.likeCount === "number" && cm.likeCount > 0 && (
                <span className="vp-cm__foot">
                  <Heart aria-hidden /> {cm.likeCount}
                </span>
              )}
            </span>
          </div>
        ))}

        <Link href={commentsHref} className="vp-more">
          Read all {formatCount(commentTotal)} comments
        </Link>
      </section>
    </div>
  );
}
