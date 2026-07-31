"use client";

import { useState } from "react";
import { Heart, Send, X } from "lucide-react";
import type { Comment } from "@/types";
import { formatCount } from "@/utils/format";
import { Sheet } from "@/components/ui/Sheet";
import { Avatar } from "@/components/ui/Avatar";
import { useToast } from "@/components/ui/Toast";
import { cn } from "@/utils/cn";
import { comments as seedCommentsData } from "@/features/feed";

type CommentsSheetProps = {
  videoId: string | null;
  creatorName: string;
  onOpenChange: (open: boolean) => void;
};

export function CommentsSheet({ videoId, creatorName, onOpenChange }: CommentsSheetProps) {
  const [list, setList] = useState<Comment[]>([]);
  const [draft, setDraft] = useState("");
  const { toast } = useToast();

  const seeded = videoId ? seedCommentsData[videoId] ?? [] : [];
  const all = [...list, ...seeded];

  const submit = () => {
    const body = draft.trim();
    if (!body) return;
    setList((prev) => [
      {
        id: `local-${Date.now()}`,
        author: { name: "You", handle: "you", avatarUrl: "" },
        body,
        likes: 0,
        createdAt: "now",
      },
      ...prev,
    ]);
    setDraft("");
    toast("Comment posted");
  };

  return (
    <Sheet open={!!videoId} onOpenChange={onOpenChange}>
      <div className="max-h-[80vh] flex flex-col">
        <header className="flex items-center justify-between px-5 pb-2 pt-1">
          <h2 className="text-headline text-ink">
            Comments <span className="ml-1 text-ink-3 tabular-nums">{all.length}</span>
          </h2>
          <button
            type="button"
            onClick={() => onOpenChange(false)}
            aria-label="Close comments"
            className="flex h-8 w-8 items-center justify-center rounded-full text-ink-3 transition-colors hover:bg-white/8 hover:text-ink"
          >
            <X size={17} strokeWidth={1.75} />
          </button>
        </header>

      <div className="min-h-0 flex-1 overflow-y-auto no-scrollbar px-5 pb-4">
        {all.length === 0 ? (
          <div className="flex flex-col items-center py-12 text-center">
            <p className="text-body text-ink-3">No comments yet</p>
            <p className="mt-1 text-caption text-ink-3">Be the first to share your thoughts</p>
          </div>
        ) : (
          <ul className="space-y-4">
            {all.map((c) => (
              <CommentRow key={c.id} comment={c} creatorName={creatorName} />
            ))}
          </ul>
        )}
      </div>

      <div className="sticky bottom-0 border-t border-line bg-surface px-3 py-2.5 pb-[calc(10px+env(safe-area-inset-bottom))]">
        <div className="flex items-center gap-2 rounded-full bg-surface-2 px-3.5">
          <input
            value={draft}
            onChange={(e) => setDraft(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === "Enter") submit();
            }}
            placeholder="Add a comment..."
            className="flex-1 bg-transparent py-2.5 text-body text-ink placeholder:text-ink-3 focus:outline-none"
            aria-label="Comment input"
          />
          <button
            type="button"
            onClick={submit}
            disabled={!draft.trim()}
            aria-label="Post comment"
            className={cn(
              "flex h-8 w-8 items-center justify-center rounded-full transition-colors duration-state ease-calm disabled:opacity-30",
              draft.trim() ? "text-accent hover:bg-white/8" : "text-ink-3"
            )}
          >
            <Send size={17} strokeWidth={1.75} />
          </button>
        </div>
      </div>
      </div>
    </Sheet>
  );
}

function CommentRow({ comment, creatorName }: { comment: Comment; creatorName: string }) {
  const [liked, setLiked] = useState(false);
  const isCreator = comment.isCreator || comment.author.name === creatorName;
  return (
    <li className="flex gap-3">
      <Avatar src={comment.author.avatarUrl} alt={comment.author.name} size={32} />
      <div className="min-w-0 flex-1">
        <div className="flex items-center gap-1">
          <span className="text-caption font-medium text-ink">{comment.author.name}</span>
          {isCreator && (
            <span className="rounded-rsm bg-accent-soft px-1.5 py-0.5 text-micro font-semibold text-accent">
              Creator
            </span>
          )}
          <span className="text-caption text-ink-3">· {comment.createdAt}</span>
        </div>
        <p className="mt-0.5 text-body leading-snug text-ink">{comment.body}</p>
        <button
          type="button"
          onClick={() => setLiked((v) => !v)}
          className="mt-1 flex items-center gap-1 text-caption text-ink-3 hover:text-ink-2"
        >
          <Heart
            size={12}
            strokeWidth={1.75}
            fill={liked ? "currentColor" : "none"}
            className={liked ? "text-like" : ""}
          />
          <span className="tabular-nums">{formatCount(comment.likes + (liked ? 1 : 0))}</span>
        </button>
      </div>
    </li>
  );
}
