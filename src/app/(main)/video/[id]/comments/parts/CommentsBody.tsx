"use client";

import { MessageCircle, TriangleAlert } from "lucide-react";
import type { Comment } from "@/types";
import { CommentRow } from "./CommentRow";

function SkeletonRow() {
  return (
    <div className="vp-cm-skel" aria-hidden="true">
      <span className="vp-skel vp-cm-skel__ava">
        <span className="vp-shimmer" />
      </span>
      <span className="vp-cm-skel__body">
        <span className="vp-skel vp-cm-skel__line">
          <span className="vp-shimmer" />
        </span>
        <span className="vp-skel vp-cm-skel__line vp-cm-skel__line--wide">
          <span className="vp-shimmer" />
        </span>
      </span>
    </div>
  );
}

export function CommentsBody({
  loading,
  error,
  onRetry,
  total,
  pinned,
  rest,
  creatorName,
  currentUserId,
  onReply,
  onDelete,
  hasMore,
  loadingMore,
  moreError,
  onLoadMore,
}: {
  loading: boolean;
  error?: boolean;
  onRetry?: () => void;
  total: number;
  pinned?: Comment;
  rest: Comment[];
  creatorName: string;
  currentUserId: string | null;
  onReply: (handle: string) => void;
  onDelete: (commentId: string) => void;
  hasMore?: boolean;
  loadingMore?: boolean;
  moreError?: boolean;
  onLoadMore?: () => void;
}) {
  if (loading) {
    return (
      <div className="vp-cm-list" aria-busy="true" aria-label="Loading comments">
        <SkeletonRow />
        <SkeletonRow />
        <SkeletonRow />
        <SkeletonRow />
      </div>
    );
  }

  if (error) {
    return (
      <div className="vp-cm-empty">
        <span className="vp-cm-empty-icon">
          <TriangleAlert size={22} strokeWidth={1.6} aria-hidden="true" />
        </span>
        <p className="vp-cm-empty-title">Something went wrong</p>
        <p className="vp-cm-empty-sub">
          Comments couldn&apos;t load. Check your connection and try again.
        </p>
        {onRetry && (
          <button type="button" className="vp-cm-retry" onClick={onRetry}>
            Try again
          </button>
        )}
      </div>
    );
  }

  if (total === 0) {
    return (
      <div className="vp-cm-empty">
        <span className="vp-cm-empty-icon">
          <MessageCircle size={22} strokeWidth={1.6} aria-hidden="true" />
        </span>
        <p className="vp-cm-empty-title">No comments yet</p>
        <p className="vp-cm-empty-sub">Be the first to share your thoughts.</p>
      </div>
    );
  }

  const rows = pinned ? [pinned, ...rest] : rest;

  return (
    <>
      <ul className="vp-cm-list">
        {rows.map((comment, index) => (
          <li
            key={comment.id}
            className={index === 0 ? "vp-cm-item vp-cm-item--top" : "vp-cm-item"}
          >
            <CommentRow
              comment={comment}
              creatorName={creatorName}
              onReply={onReply}
              currentUserId={currentUserId}
              onDelete={onDelete}
            />
          </li>
        ))}
      </ul>

      {hasMore && (
        <div className="vp-cm-more">
          <button type="button" className="vp-cm-retry" onClick={onLoadMore} disabled={loadingMore}>
            {moreError ? "Couldn't load more. Try again" : loadingMore ? "Loading…" : "Load more comments"}
          </button>
        </div>
      )}

      <p className="vp-cm-fine">
        Top first ranks by likes. Creator comments stay on top.
      </p>
    </>
  );
}
