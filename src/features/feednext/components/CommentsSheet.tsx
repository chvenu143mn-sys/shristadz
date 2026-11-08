"use client";

import { useCallback, useRef, useState } from "react";
import { X } from "lucide-react";
import { formatCount } from "@/utils/format";
import { useComments } from "@/hooks/useComments";
import { useFocusTrap } from "@/hooks/useFocusTrap";
import type { FeedAuthState } from "../interactions";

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
  const [text, setText] = useState(() => {
    try {
      return sessionStorage.getItem(`getnayi:comment-draft:${videoId}`) ?? "";
    } catch {
      return "";
    }
  });
  const [postError, setPostError] = useState<string | null>(null);
  const [pending, setPending] = useState<string | null>(null);
  const inputRef = useRef<HTMLInputElement | null>(null);
  const sheetRef = useRef<HTMLDivElement | null>(null);
  const { comments, loadError, sending, postComment, reload } = useComments(videoId);
  useFocusTrap(sheetRef, true, inputRef);

  const submit = useCallback(async () => {
    const trimmed = text.trim();
    if (!trimmed || sending) return;
    if (authState !== "AUTHENTICATED") {
      try {
        sessionStorage.setItem(`getnayi:comment-draft:${videoId}`, trimmed);
      } catch {
        // Stashing the draft is a convenience for after sign-in; onRequireAuth below runs either way.
      }
      onRequireAuth();
      return;
    }
    setPostError(null);
    setPending(trimmed);
    setText("");
    try {
      sessionStorage.removeItem(`getnayi:comment-draft:${videoId}`);
    } catch {
      // Clearing a posted draft is cosmetic bookkeeping.
    }
    const result = await postComment(trimmed);
    setPending(null);
    if (result.ok) {
      onCommented(videoId);
      return;
    }
    if (result.reason === "unauthorized") {
      try {
        sessionStorage.setItem(`getnayi:comment-draft:${videoId}`, trimmed);
      } catch {
        // Keep the text for after sign-in; if storage is full the input is restored on the next line anyway.
      }
      setText(trimmed);
      onRequireAuth();
      return;
    }
    setText(trimmed);
    setPostError(result.message ?? "Couldn't post comment");
  }, [text, sending, authState, videoId, onCommented, onRequireAuth, postComment]);

  return (
    <>
      <div className="fn-sheet-scrim" onClick={onClose} aria-hidden />
      <div className="fn-sheet" ref={sheetRef} role="dialog" aria-modal="true" aria-label="Comments">
        <div className="fn-sheet-panel">
          <div className="fn-sheet-handle" aria-hidden />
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
              <div className="fn-sheet-empty">
                Couldn&apos;t load comments. Try again later.
                <div>
                  <button
                    type="button"
                    onClick={reload}
                    style={{
                      marginTop: 12,
                      padding: "8px 18px",
                      borderRadius: 12,
                      border: 0,
                      background: "var(--color-surface2)",
                      color: "var(--color-ink)",
                      fontSize: 13,
                      fontWeight: 600,
                      cursor: "pointer",
                    }}
                  >
                    Retry
                  </button>
                </div>
              </div>
            )}
            {comments !== null && comments.length === 0 && !loadError && !pending && (
              <div className="fn-sheet-empty">No comments yet. Start the conversation.</div>
            )}
            {pending && (
              <div className="fn-comment fn-comment--pending" aria-live="polite">
                <span className="fn-avatar fn-avatar-fallback" style={{ width: 32, height: 32, fontSize: 13 }}>
                  Y
                </span>
                <div className="fn-comment-body">
                  <span className="fn-comment-user">You · Sending…</span>
                  <p className="fn-comment-text" style={{ margin: 0 }}>
                    {pending}
                  </p>
                </div>
              </div>
            )}
            {comments?.map((comment) => {
              const name =
                comment.user.username || comment.user.name || "user";
              return (
                <div key={comment.id} className="fn-comment">
                  {comment.user.image ? (
                    // eslint-disable-next-line @next/next/no-img-element
                    <img loading="lazy" decoding="async" src={comment.user.image}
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
            <div className="fn-sheet-empty" role="alert" style={{ padding: "0 16px 8px" }}>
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
              disabled={sending || (text.trim().length === 0 && !pending)}
            >
              {sending ? "Posting…" : "Post"}
            </button>
          </div>
        </div>
      </div>
    </>
  );
}
