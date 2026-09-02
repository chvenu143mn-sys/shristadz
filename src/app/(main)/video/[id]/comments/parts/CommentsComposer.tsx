"use client";

import { Send } from "lucide-react";

export function CommentsComposer({
  replyTo,
  draft,
  onDraftChange,
  onSubmit,
  onCancelReply,
  disabled,
}: {
  replyTo: string | null;
  draft: string;
  onDraftChange: (value: string) => void;
  onSubmit: () => void;
  onCancelReply: () => void;
  disabled?: boolean;
}) {
  return (
    <div className="vp-cm-composer-wrap">
      <div className="vp-cm-composer-inner">
        {replyTo && (
          <div className="vp-cm-replybar">
            <span>
              Replying to <strong>@{replyTo}</strong>
            </span>
            <button type="button" onClick={onCancelReply}>
              Cancel
            </button>
          </div>
        )}
        <div className="vp-cm-composer">
          <input
            value={draft}
            onChange={(e) => onDraftChange(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === "Enter") onSubmit();
            }}
            placeholder="Add a comment..."
            className="vp-cm-input"
            aria-label="Comment input"
          />
          <button
            type="button"
            onClick={onSubmit}
            disabled={!draft.trim() || disabled}
            aria-label="Post comment"
            className="vp-cm-send"
          >
            {disabled ? "Posting…" : <Send size={17} strokeWidth={1.75} />}
          </button>
        </div>
      </div>
    </div>
  );
}
