"use client";

import { Heart, MessageCircle, Share2, Bookmark, Flag, ChevronRight } from "lucide-react";
import { Avatar } from "@/lib/ui/Avatar";
import { VerifiedBadge } from "@/lib/ui/Badge";
import { formatCount, formatPrice } from "@/utils/format";
import { optimizedImageUrl } from "@/lib/image";
import { HashtagText } from "@/components/HashtagText";
import { ReportSheet } from "@/components/ReportSheet";
import { useState } from "react";
import type { SocialProof } from "../../VideoPlayerPageClient";
import type { VideoPost } from "@/types";

type PlayerContentProps = {
  post: VideoPost;
  socialProof?: SocialProof | null;
  likeCount: number;
  progress: number;
  showCreatorInfo: boolean;
  isLiked: boolean;
  isSaved: boolean;
  onCreatorProfile: () => void;
  onProductTag?: () => void;
  onLike: () => void;
  onComments: () => void;
  onShare: () => void;
  onSave: () => void;
};

export function PlayerContent({
  post,
  socialProof,
  likeCount,
  progress,
  showCreatorInfo,
  isLiked,
  isSaved,
  onCreatorProfile,
  onProductTag,
  onLike,
  onComments,
  onShare,
  onSave,
}: PlayerContentProps) {
  const [reportOpen, setReportOpen] = useState(false);

  const closeReport = () => setReportOpen(false);

  return (
    <div className="vp-bottom">
      <div className="vp-progress" aria-hidden>
        <div className="vp-progress-fill" style={{ width: `${progress}%` }} />
      </div>

      <div className="vp-content">
        <p className="vp-caption">
          <HashtagText text={post.caption} />
        </p>
        <span className="vp-meta">
          <span style={{ fontVariantNumeric: "tabular-nums" }}>{formatCount(likeCount)} likes</span>
          <span className="vp-meta-dot">•</span>
          <span>{new Date(post.createdAt).toLocaleDateString("en-IN", { day: "numeric", month: "short", year: "numeric" })}</span>
        </span>
        {socialProof && socialProof.weeklyViewers > 0 && (
          <p className="vp-socialproof">
            <strong>{formatCount(socialProof.weeklyViewers)}</strong> people watched this week
            {socialProof.weeklyStoreClicks > 0 && (
              <>
                {" "}
                · <strong>{formatCount(socialProof.weeklyStoreClicks)}</strong> checked the price
              </>
            )}
          </p>
        )}

        <div className={`vp-creator-panel ${showCreatorInfo ? "vp-creator-panel--open" : "vp-creator-panel--collapsed"}`}>
          <div className="vp-creator-row">
            <span className="vp-creator-left">
              <Avatar src={post.creator.avatarUrl} alt={post.creator.displayName} size={44} />
              <span>
                <span className="vp-creator-name">
                  {post.creator.displayName}
                  {post.creator.verified && <VerifiedBadge size={13} />}
                </span>
                <span className="vp-creator-handle">@{post.creator.username}</span>
              </span>
            </span>
            <button type="button" onClick={onCreatorProfile} className="vp-creator-link">
              View profile
            </button>
          </div>

          {post.product.id && onProductTag && (
            <div
              role="button"
              tabIndex={0}
              onClick={onProductTag}
              onKeyDown={(e) => {
                if (e.key === "Enter" || e.key === " ") {
                  e.preventDefault();
                  onProductTag();
                }
              }}
              className="vp-product-tag"
            >
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img loading="lazy" decoding="async" src={optimizedImageUrl(post.product.imageUrl, { width: 80, height: 80, fit: "cover" })}
                alt=""
                className="vp-product-thumb"
              />
              <span className="vp-product-meta">
                <span className="vp-product-title">{post.product.title}</span>
                <span className="vp-product-price">{formatPrice(post.product.price)}</span>
              </span>
              <span className="vp-product-chevron" role="presentation">
                <ChevronRight size={16} strokeWidth={2} aria-hidden />
              </span>
            </div>
          )}
        </div>

        <div className="vp-actions">
          <span className="vp-actions-left">
            <button
              type="button"
              onClick={onLike}
              aria-pressed={isLiked}
              aria-label={isLiked ? "Unlike" : "Like"}
              className={`vp-action ${isLiked ? "vp-action--liked" : ""}`}
            >
              <Heart size={28} fill={isLiked ? "currentColor" : "none"} aria-hidden />
              <span className="vp-action-count">{formatCount(likeCount)}</span>
            </button>

            <button
              type="button"
              onClick={onComments}
              aria-label="Comments"
              className="vp-action"
            >
              <MessageCircle size={28} aria-hidden />
              <span className="vp-action-count">{formatCount(post.comments)}</span>
            </button>

            <button
              type="button"
              onClick={onShare}
              aria-label="Share"
              className="vp-action"
            >
              <Share2 size={28} aria-hidden />
              <span className="vp-action-count">{formatCount(post.shares)}</span>
            </button>
          </span>

          <button
            type="button"
            onClick={onSave}
            aria-pressed={isSaved}
            aria-label={isSaved ? "Remove from saved" : "Save"}
            className="vp-action vp-action--saved"
            data-saved={isSaved ? "true" : "false"}
          >
            <Bookmark size={28} fill={isSaved ? "currentColor" : "none"} aria-hidden />
            <span className="vp-action-count">{formatCount(post.saves)}</span>
          </button>

          <button
            type="button"
            onClick={() => setReportOpen(true)}
            className="vp-action vp-action--report"
            aria-label="Report video"
          >
            <Flag size={28} aria-hidden />
          </button>

          <ReportSheet
            open={reportOpen}
            onOpenChange={closeReport}
            target={{ id: post.id, type: "video", title: post.caption.slice(0, 50) }}
          />
        </div>
      </div>
    </div>
  );
}
