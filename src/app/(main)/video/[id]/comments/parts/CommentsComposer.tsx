"use client";

import { AtSign, Send } from "lucide-react";
import { Avatar } from "@/lib/ui/Avatar";

export function CommentsComposer({
  replyTo,
  draft,
  error,
  userImage,
  onDraftChange,
  onSubmit,
  onCancelReply,
  disabled,
}: {
  replyTo: string | null;
  draft: string;
  error?: string | null;
  userImage?: string | null;
  onDraftChange: (value: string) => void;
  onSubmit: () => void;
  onCancelReply: () => void;
  disabled?: boolean;
}) {
  return (
    <form
      className="vp-cm-composer-wrap"
      onSubmit={(event) => {
        event.preventDefault();
        onSubmit();
      }}
    >
      <div className="vp-cm-composer-inner">
        {replyTo && (
          <div className="vp-cm-replybar">
            <span>
              Replying to <b>@{replyTo}</b>
            </span>
            <button type="button" onClick={onCancelReply}>
              Cancel
            </button>
          </div>
        )}
        {error && <p className="vp-cm-error">{error}</p>}
        <div className="vp-cm-composer">
          {userImage && (
            <span className="vp-cm-composer__ava">
              <Avatar src={userImage} alt="You" size={32} />
            </span>
          )}
          <label className="vp-cm-field">
            <AtSign aria-hidden="true" />
            <input
              type="text"
              value={draft}
              onChange={(event) => onDraftChange(event.target.value)}
              placeholder="Add a comment…"
              aria-label="Write a comment"
              enterKeyHint="send"
              maxLength={280}
            />
          </label>
          <button
            type="submit"
            disabled={!draft.trim() || disabled}
            aria-label="Post comment"
            className="vp-cm-send"
          >
            <Send aria-hidden="true" />
          </button>
        </div>
      </div>
    </form>
  );
}
