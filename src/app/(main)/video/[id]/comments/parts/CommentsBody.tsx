"use client";

import { MessageCircle, Pin } from "lucide-react";
import type { Comment } from "@/types";
import { VirtualList } from "@/components/ui/VirtualList";
import { CommentRow } from "./CommentRow";

export function CommentsBody({
  loading,
  total,
  pinned,
  rest,
  creatorName,
  currentUserId,
  onReply,
  onDelete,
}: {
  loading: boolean;
  total: number;
  pinned?: Comment;
  rest: Comment[];
  creatorName: string;
  currentUserId: string | null;
  onReply: (handle: string) => void;
  onDelete: (commentId: string) => void;
}) {
  return (
    <div className="vp-cm-body">
      {loading ? (
        <div className="vp-cm-loading">Loading…</div>
      ) : total === 0 ? (
        <div className="vp-cm-empty">
          <span className="vp-cm-empty-icon">
            <MessageCircle size={24} strokeWidth={1.75} />
          </span>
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
        </>
      )}
    </div>
  );
}
