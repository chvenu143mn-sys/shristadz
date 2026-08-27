"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { X } from "lucide-react";
import { formatCount } from "@/utils/format";
import type { FeedAuthState } from "../interactions";

type FeedComment = {
  id: string;
  text: string;
  createdAt: string;
  user: {
    id: string;
    name: string | null;
    username: string | null;
    image: string | null;
  };
  likeCount: number;
  isLiked: boolean;
  isCreator: boolean;
  replyCount: number;
};

type CommentsSheetProps = {
  videoId: string;
  commentCount: number;
  authState: FeedAuthState;
  onClose: () => void;
  onCommented: (videoId: string) => void;
  onRequireAuth: () => void;
};

function timeAgo(iso: string): string {
  const then = new Date(iso).getTime();
  if (Number.isNaN(then)) return "";
  const seconds = Math.max(0, Math.floor((Date.now() - then) / 1000));
  if (seconds < 60) return "now";
  const minutes = Math.floor(seconds / 60);
  if (minutes < 60) return `${minutes}m`;
  const hours = Math.floor(minutes / 60);
  if (hours < 24) return `${hours}h`;
  const days = Math.floor(hours / 24);
  if (days < 7) return `${days}d`;
  const weeks = Math.floor(days / 7);
  if (weeks < 5) return `${weeks}w`;
  const months = Math.floor(days / 30);
  if (months < 12) return `${months}mo`;
  return `${Math.floor(days / 365)}y`;
}

export function CommentsSheet({
  videoId,
  commentCount,
  authState,
  onClose,
  onCommented,
  onRequireAuth,
}: CommentsSheetProps) {
  const [comments, setComments] = useState<FeedComment[] | null>(null);
  const [loadError, setLoadError] = useState(false);
  const [text, setText] = useState("");
  const [sending, setSending] = useState(false);
  const [postError, setPostError] = useState<string | null>(null);
  const inputRef = useRef<HTMLInputElement | null>(null);

  useEffect(() => {
    let cancelled = false;
    fetch(`/api/videos/${videoId}/comments?limit=50`)
      .then(async (res) => {
        if (!res.ok) throw new Error("Failed");
        return res.json();
      })
      .then((data: { comments?: FeedComment[] }) => {
        if (!cancelled) setComments(data.comments ?? []);
      })
      .catch(() => {
        if (!cancelled) setLoadError(true);
      });
    return () => {
      cancelled = true;
    };
  }, [videoId]);

  const submit = useCallback(async () => {
    const trimmed = text.trim();
    if (!trimmed || sending) return;
    if (authState !== "AUTHENTICATED") {
      onRequireAuth();
      return;
    }
    setSending(true);
    setPostError(null);
    try {
      const res = await fetch(`/api/videos/${videoId}/comments`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ text: trimmed }),
      });
      if (res.status === 401) {
        onRequireAuth();
        return;
      }
      const data = await res.json();
      if (!res.ok) {
        setPostError(typeof data?.error === "string" ? data.error : "Couldn't post comment");
        return;
      }
      if (data?.comment) {
        setComments((prev) => [data.comment as FeedComment, ...(prev ?? [])]);
      }
      setText("");
      onCommented(videoId);
    } catch {
      setPostError("Couldn't post comment");
    } finally {
      setSending(false);
    }
  }, [text, sending, authState, videoId, onCommented, onRequireAuth]);

  return (
    <>
      <div className="fn-sheet-scrim" onClick={onClose} aria-hidden />
      <div className="fn-sheet" role="dialog" aria-modal="true" aria-label="Comments">
        <div className="fn-sheet-panel" style={{ height: "min(72dvh, 660px)" }}>
          <div className="fn-sheet-header">
            <span className="fn-sheet-title">
              {commentCount > 0 ? `${formatCount(commentCount)} comments` : "Comments"}
            </span>
            <button type="button" className="fn-sheet-close" onClick={onClose} aria-label="Close">
              <X size={16} strokeWidth={2.2} />
            </button>
          </div>
          <div className="fn-sheet-body" style={{ flex: 1 }}>
            {comments === null && !loadError && (
              <div className="fn-sheet-loading">
                <div className="fn-spinner" role="status" aria-label="Loading comments" />
              </div>
            )}
            {loadError && (
              <div className="fn-sheet-empty">Couldn&apos;t load comments. Try again later.</div>
            )}
            {comments !== null && comments.length === 0 && !loadError && (
              <div className="fn-sheet-empty">No comments yet. Start the conversation.</div>
            )}
            {comments?.map((comment) => {
              const name =
                comment.user.username || comment.user.name || "user";
              return (
                <div key={comment.id} className="fn-comment">
                  {comment.user.image ? (
                    // eslint-disable-next-line @next/next/no-img-element
                    <img
                      src={comment.user.image}
                      alt=""
                      className="fn-avatar"
                      width={32}
                      height={32}
                    />
                  ) : (
                    <span
                      className="fn-avatar fn-avatar-fallback"
                      style={{ width: 32, height: 32, fontSize: 13 }}
                    >
                      {name.charAt(0).toUpperCase()}
                    </span>
                  )}
                  <div className="fn-comment-body">
                    <span className="fn-comment-user">
                      {name}
                      {comment.isCreator ? " · Creator" : ""}
                    </span>
                    <p className="fn-comment-text" style={{ margin: 0 }}>
                      {comment.text}
                    </p>
                    <span className="fn-comment-time">{timeAgo(comment.createdAt)}</span>
                  </div>
                </div>
              );
            })}
          </div>
          {postError && (
            <div className="fn-sheet-empty" style={{ padding: "0 16px 8px" }}>
              {postError}
            </div>
          )}
          <div className="fn-composer">
            <input
              ref={inputRef}
              className="fn-composer-input"
              value={text}
              onChange={(e) => setText(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === "Enter") {
                  e.preventDefault();
                  submit();
                }
              }}
              placeholder={
                authState === "AUTHENTICATED" ? "Add a comment…" : "Sign in to comment"
              }
              maxLength={600}
              aria-label="Add a comment"
            />
            <button
              type="button"
              className="fn-composer-send"
              onClick={submit}
              disabled={sending || text.trim().length === 0}
            >
              {sending ? "Posting…" : "Post"}
            </button>
          </div>
        </div>
      </div>
    </>
  );
}
