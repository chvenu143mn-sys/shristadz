"use client";

import { useState } from "react";
import { Heart, Trash2, Flag } from "lucide-react";
import type { Comment } from "@/types";
import { formatCount } from "@/utils/format";
import { Avatar } from "@/components/ui/Avatar";
import { ReportButton } from "@/components/ReportButton";

export function CommentRow({
  comment,
  creatorName,
  onReply,
  currentUserId,
  onDelete,
}: {
  comment: Comment;
  creatorName: string;
  onReply: (handle: string) => void;
  currentUserId: string | null;
  onDelete: (commentId: string) => void;
}) {
  const [liked, setLiked] = useState(false);
  const isCreator = comment.isCreator || comment.author.name === creatorName;
  const isMine = !!currentUserId && comment.authorId === currentUserId;
  return (
    <div className="vp-comment-row">
      <Avatar src={comment.author.avatarUrl} alt={comment.author.name} size={32} />
      <div className="vp-comment-body">
        <span className="vp-comment-head">
          <span className="vp-comment-name">{comment.author.name}</span>
          {isCreator && <span className="vp-comment-creator">Creator</span>}
          <span className="vp-comment-time">· {comment.createdAt}</span>
        </span>
        <p className="vp-comment-text">{comment.body}</p>
        <span className="vp-comment-actions">
          <button
            type="button"
            onClick={() => setLiked((v) => !v)}
            aria-pressed={liked}
            aria-label={`Like comment, ${formatCount(comment.likes)} likes`}
            className={`vp-comment-like ${liked ? "vp-comment-like--liked" : ""}`}
          >
            <Heart size={12} strokeWidth={1.75} fill={liked ? "currentColor" : "none"} />
            <span style={{ fontVariantNumeric: "tabular-nums" }}>{formatCount(comment.likes + (liked ? 1 : 0))}</span>
          </button>
          <button type="button" onClick={() => onReply(comment.author.handle)} className="vp-comment-reply">
            Reply
          </button>
          {isMine && (
            <button type="button" onClick={() => onDelete(comment.id)} aria-label="Delete comment" className="vp-comment-delete">
              <Trash2 size={12} strokeWidth={1.75} />
              Delete
            </button>
          )}
          {!isMine && (
            <ReportButton
              target={{ id: comment.id, type: "comment", title: comment.body.slice(0, 50) }}
              variant="inline"
            />
          )}
        </span>
      </div>
    </div>
  );
}
