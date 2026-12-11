"use client";

import { MessageCircle, Pin, TriangleAlert } from "lucide-react";
import type { Comment } from "@/types";
import { VirtualList } from "@/lib/ui/VirtualList";
import { CommentRow } from "./CommentRow";

const controlStyle = {
  padding: "8px 18px",
  borderRadius: "var(--radius-rmd)",
  border: 0,
  background: "var(--cm-surface-2)",
  color: "var(--cm-ink)",
  fontSize: 13,
  fontWeight: 600,
  cursor: "pointer",
} as const;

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
  return (
    <div className="vp-cm-body">
      {loading ? (
        <div className="vp-cm-loading">Loading…</div>
      ) : error ? (
        <div className="vp-cm-empty">
          <TriangleAlert size={40} strokeWidth={1.5} aria-hidden="true" className="text-ink-3" />
          <p className="vp-cm-empty-title">Something went wrong</p>
          <p className="vp-cm-empty-sub">Comments couldn&apos;t load. Check your connection and try again.</p>
          {onRetry && (
            <button type="button" onClick={onRetry} style={{ ...controlStyle, marginTop: 16 }}>
              Retry
            </button>
          )}
        </div>
      ) : total === 0 ? (
        <div className="vp-cm-empty">
          <MessageCircle size={40} strokeWidth={1.5} aria-hidden="true" className="text-ink-3" />
          <p className="vp-cm-empty-title">No comments yet</p>
          <p className="vp-cm-empty-sub">Be the first to share your thoughts.</p>
        </div>
      ) : (
        <>
          {pinned && (
            <section aria-label="Pinned comment">
              <span className="vp-cm-pinned-label">
                <Pin size={11} strokeWidth={2} />
                Pinned by creator
              </span>
              <div className="vp-cm-pinned">
                <CommentRow comment={pinned} creatorName={creatorName} onReply={onReply} currentUserId={currentUserId} onDelete={onDelete} />
              </div>
            </section>
          )}
          <div className="vp-cm-list">
            <VirtualList
              items={rest}
              rowKey={(c) => c.id}
              estimateSize={84}
              height="100%"
              rowClassName="pb-5"
              renderItem={(c) => (
                <CommentRow comment={c} creatorName={creatorName} onReply={onReply} currentUserId={currentUserId} onDelete={onDelete} />
              )}
            />
          </div>
          {hasMore && (
            <div style={{ display: "flex", justifyContent: "center", padding: "12px 0 16px", paddingBottom: "calc(16px + env(safe-area-inset-bottom) + 112px)" }}>
              <button type="button" onClick={onLoadMore} disabled={loadingMore} style={controlStyle}>
                {moreError ? "Couldn't load more. Retry" : loadingMore ? "Loading…" : "Load more comments"}
              </button>
            </div>
          )}
        </>
      )}
    </div>
  );
}
