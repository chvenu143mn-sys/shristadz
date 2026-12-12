"use client";

import { useState } from "react";
import { Heart, MessageCircle, Trash2 } from "lucide-react";
import type { Comment } from "@/types";
import { formatCount } from "@/utils/format";
import { Avatar } from "@/lib/ui/Avatar";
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
  const likes = comment.likes + (liked ? 1 : 0);

  return (
    <div className="vp-cm-row">
      <span className="vp-cm-row__ava">
        <Avatar src={comment.author.avatarUrl} alt={comment.author.name} size={32} />
      </span>
      <div className="vp-cm-row__body">
        <span className="vp-cm-row__who">
          <b>@{comment.author.handle}</b>
          <i>{comment.createdAt}</i>
          {isMine && <em className="vp-cm-badge">You</em>}
          {isCreator && <em className="vp-cm-badge vp-cm-badge--ink">Creator</em>}
        </span>
        <p className="vp-cm-row__text">{comment.body}</p>
        <div className="vp-cm-row__acts">
          <button
            type="button"
            onClick={() => setLiked((v) => !v)}
            aria-pressed={liked}
            aria-label={`Like comment, ${formatCount(likes)} likes`}
            className={liked ? "vp-cm-mini is-on" : "vp-cm-mini"}
          >
            <Heart aria-hidden="true" fill={liked ? "currentColor" : "none"} />
            {formatCount(likes)}
          </button>
          <button
            type="button"
            onClick={() => onReply(comment.author.handle)}
            className="vp-cm-mini"
            aria-label={`Reply to @${comment.author.handle}`}
          >
            <MessageCircle aria-hidden="true" />
            Reply
          </button>
          {isMine && (
            <button
              type="button"
              onClick={() => onDelete(comment.id)}
              className="vp-cm-mini vp-cm-mini--danger"
              aria-label="Delete comment"
            >
              <Trash2 aria-hidden="true" />
              Delete
            </button>
          )}
          {!isMine && (
            <ReportButton
              className="vp-cm-mini"
              target={{ id: comment.id, type: "comment", title: comment.body.slice(0, 50) }}
            />
          )}
        </div>
      </div>
    </div>
  );
}
