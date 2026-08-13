"use client";

import { useState, useRef, useEffect, useCallback } from "react";
import { Heart, Send, X, ArrowDownWideNarrow } from "lucide-react";
import type { Comment, VideoPost } from "@/types";
import { formatCount } from "@/utils/format";
import { Sheet } from "@/components/ui/Sheet";
import { Avatar } from "@/components/ui/Avatar";
import { VerifiedBadge } from "@/components/ui/Badge";
import { useToast } from "@/components/ui/Toast";
import { cn } from "@/utils/cn";
import { apiComment, apiVideo } from "@/features/feed/mappers";

type CommentsSheetProps = {
  videoId: string | null;
  creatorName: string;
  onOpenChange: (open: boolean) => void;
};

export function CommentsSheet({ videoId, creatorName, onOpenChange }: CommentsSheetProps) {
  const [list, setList] = useState<Comment[]>([]);
  const [video, setVideo] = useState<VideoPost | null>(null);
  const [draft, setDraft] = useState("");
  const [replyingTo, setReplyingTo] = useState<string | null>(null);
  const [sort, setSort] = useState<"top" | "new">("top");
  const inputRef = useRef<HTMLInputElement>(null);
  const { toast } = useToast();

  const [prevVideoId, setPrevVideoId] = useState(videoId);
  if (prevVideoId !== videoId) {
    setPrevVideoId(videoId);
    setList([]);
    setVideo(null);
    setReplyingTo(null);
  }

  const loadComments = useCallback((id: string) => {
    fetch(`/api/videos/${id}/comments`)
      .then((res) => (res.ok ? res.json() : null))
      .then((json) => {
        if (json) setList((json.comments ?? []).map(apiComment));
      })
      .catch(() => {});
  }, []);

  useEffect(() => {
    if (!videoId) return;
    let cancelled = false;
    fetch(`/api/videos/${videoId}`)
      .then((r) => (r.ok ? r.json() : null))
      .then((json) => {
        if (cancelled || !json?.video) return;
        setVideo(apiVideo(json.video));
      })
      .catch(() => {});
    loadComments(videoId);
    return () => {
      cancelled = true;
    };
  }, [videoId, loadComments]);

  const submit = async () => {
    const body = draft.trim();
    if (!body) return;
    if (replyingTo) {
      const parentId = replyingTo.replace(/^reply-/, "");
      setList((prev) => {
        const patch = (items: Comment[]): Comment[] =>
          items.map((c) =>
            c.id === parentId
              ? {
                  ...c,
                  replies: [
                    ...(c.replies ?? []),
                    {
                      id: `local-${Date.now()}`,
                      author: { name: "You", handle: "you", avatarUrl: "" },
                      body,
                      likes: 0,
                      createdAt: "now",
                    },
                  ],
                }
              : c
          );
        return patch(prev);
      });
      toast("Reply posted");
    } else {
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
      if (videoId) {
        try {
          await fetch(`/api/videos/${videoId}/comments`, {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({ text: body }),
          });
        } catch {
          // optimistic entry already shown
        }
      }
      toast("Comment posted");
    }
    setDraft("");
    setReplyingTo(null);
  };

  const startReply = (commentId: string) => {
    setReplyingTo(`reply-${commentId}`);
    inputRef.current?.focus();
  };

  const sorted = [...list].sort((a, b) =>
    sort === "top" ? b.likes - a.likes : 0
  );

  return (
    <Sheet open={!!videoId} onOpenChange={onOpenChange}>
      <div className="flex max-h-[85vh] flex-col">
        <header className="flex items-center justify-between px-5 pb-2 pt-1">
          <div className="flex items-center gap-3">
            <h2 className="text-headline text-ink">
              Comments{" "}
              <span className="ml-1 text-ink-3 tabular-nums">{list.length}</span>
            </h2>
            <button
              type="button"
              onClick={() => setSort((s) => (s === "top" ? "new" : "top"))}
              className={cn(
                "flex items-center gap-1 rounded-full px-2.5 py-1 text-micro font-semibold transition-colors duration-state ease-calm",
                sort === "top" ? "bg-surface-2 text-ink" : "bg-white/8 text-ink-2"
              )}
            >
              <ArrowDownWideNarrow size={12} strokeWidth={2} />
              {sort === "top" ? "Top" : "New"}
            </button>
          </div>
          <button
            type="button"
            onClick={() => onOpenChange(false)}
            aria-label="Close comments"
            className="flex h-11 w-11 items-center justify-center rounded-full text-ink-3 transition-colors hover:bg-white/8 hover:text-ink"
          >
            <X size={17} strokeWidth={1.75} />
          </button>
        </header>

        {video && (
          <div className="mx-5 mb-3 flex items-center gap-3 rounded-rsm border border-line bg-surface-2/60 p-2.5">
            <div className="h-14 w-10 shrink-0 overflow-hidden rounded-[4px] bg-surface-2">
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img
                src={video.posterUrl}
                alt=""
                className="h-full w-full object-cover"
              />
            </div>
            <div className="min-w-0 flex-1">
              <p className="truncate text-caption font-semibold text-ink">
                {video.caption || video.creator.displayName}
              </p>
              <p className="truncate text-micro text-ink-3">
                {video.music}
              </p>
            </div>
            <span className="shrink-0 rounded-full bg-surface-2 px-2 py-0.5 text-micro font-semibold text-ink-3">
              Top
            </span>
          </div>
        )}

        <div className="min-h-0 flex-1 overflow-y-auto no-scrollbar px-5 pb-4">
          {sorted.length === 0 ? (
            <div className="flex flex-col items-center py-12 text-center">
              <p className="text-body text-ink-3">No comments yet</p>
              <p className="mt-1 text-caption text-ink-3">
                Be the first to share your thoughts
              </p>
            </div>
          ) : (
            <ul className="space-y-4">
              {sorted.map((c) => (
                <CommentRow
                  key={c.id}
                  comment={c}
                  creatorName={creatorName}
                  onReply={startReply}
                />
              ))}
            </ul>
          )}
        </div>

        <div className="sticky bottom-0 border-t border-line bg-surface px-3 py-2.5 pb-[calc(10px+env(safe-area-inset-bottom))]">
          <div className="flex items-center gap-2">
            <Avatar src="" alt="You" size={30} className="shrink-0" />
            <div className="flex flex-1 items-center gap-2 rounded-full bg-surface-2 px-3.5">
              <input
                ref={inputRef}
                value={draft}
                onChange={(e) => setDraft(e.target.value)}
                onKeyDown={(e) => {
                  if (e.key === "Enter") submit();
                }}
                placeholder={
                  replyingTo ? "Reply to commentâ€¦" : "Add a commentâ€¦"
                }
                className="flex-1 bg-transparent py-2.5 text-body text-ink placeholder:text-ink-3 focus:outline-none"
                aria-label="Comment input"
              />
              {replyingTo && (
                <button
                  type="button"
                  onClick={() => setReplyingTo(null)}
                  className="shrink-0 text-micro text-ink-3 hover:text-ink"
                >
                  Cancel
                </button>
              )}
              <button
                type="button"
                onClick={submit}
                disabled={!draft.trim()}
                aria-label="Post comment"
                className={cn(
                  "flex h-11 w-11 items-center justify-center rounded-full transition-colors duration-state ease-calm disabled:opacity-30",
                  draft.trim() ? "text-ink hover:bg-surface-2" : "text-ink-3"
                )}
              >
                <Send size={17} strokeWidth={1.75} />
              </button>
            </div>
          </div>
        </div>
      </div>
    </Sheet>
  );
}

function CommentRow({
  comment,
  creatorName,
  onReply,
}: {
  comment: Comment;
  creatorName: string;
  onReply: (id: string) => void;
}) {
  const [liked, setLiked] = useState(false);
  const [replies, setReplies] = useState<Comment[]>(comment.replies ?? []);
  const isCreator = comment.isCreator || comment.author.name === creatorName;

  return (
    <li>
      <div className="flex gap-3">
        <Avatar
          src={comment.author.avatarUrl}
          alt={comment.author.name}
          size={32}
        />
        <div className="min-w-0 flex-1">
          <div className="flex flex-wrap items-center gap-1">
            <span className="text-caption font-medium text-ink">
              {comment.author.name}
            </span>
            {comment.verified && (
              <span className="inline-flex translate-y-px">
                <VerifiedBadge size={12} />
              </span>
            )}
            {isCreator && (
              <span className="rounded-rsm bg-surface-2 px-1.5 py-0.5 text-micro font-semibold text-ink">
                Creator
              </span>
            )}
            <span className="text-caption text-ink-3">Â· {comment.createdAt}</span>
          </div>
          <p className="mt-0.5 text-body leading-snug text-ink">{comment.body}</p>
          <div className="mt-1 flex items-center gap-4">
            <button
              type="button"
              onClick={() => setLiked((v) => !v)}
              className="flex items-center gap-1 text-caption text-ink-3 hover:text-ink-2"
            >
              <Heart
                size={12}
                strokeWidth={1.75}
                fill={liked ? "currentColor" : "none"}
                className={liked ? "text-like" : ""}
              />
              <span className="tabular-nums">
                {formatCount(comment.likes + (liked ? 1 : 0))}
              </span>
            </button>
            <button
              type="button"
              onClick={() => onReply(comment.id)}
              className="text-caption font-semibold text-ink-3 transition-colors duration-state ease-calm hover:text-ink"
            >
              Reply
            </button>
          </div>
        </div>
      </div>

      {replies.length > 0 && (
        <div className="ml-8 mt-3 space-y-3 border-l-2 border-line pl-3">
          {replies.map((r) => (
            <ReplyRow key={r.id} reply={r} creatorName={creatorName} />
          ))}
        </div>
      )}
    </li>
  );
}

function ReplyRow({ reply, creatorName }: { reply: Comment; creatorName: string }) {
  const [liked, setLiked] = useState(false);
  const isCreator = reply.isCreator || reply.author.name === creatorName;
  return (
    <div className="flex gap-3">
      <Avatar src={reply.author.avatarUrl} alt={reply.author.name} size={26} />
      <div className="min-w-0 flex-1">
        <div className="flex flex-wrap items-center gap-1">
          <span className="text-caption font-medium text-ink">
            {reply.author.name}
          </span>
          {reply.verified && (
            <span className="inline-flex translate-y-px">
              <VerifiedBadge size={12} />
            </span>
          )}
          {isCreator && (
            <span className="rounded-rsm bg-surface-2 px-1.5 py-0.5 text-micro font-semibold text-ink">
              Creator
            </span>
          )}
          <span className="text-caption text-ink-3">Â· {reply.createdAt}</span>
        </div>
        <p className="mt-0.5 text-body leading-snug text-ink">{reply.body}</p>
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
          <span className="tabular-nums">
            {formatCount(reply.likes + (liked ? 1 : 0))}
          </span>
        </button>
      </div>
    </div>
  );
}
