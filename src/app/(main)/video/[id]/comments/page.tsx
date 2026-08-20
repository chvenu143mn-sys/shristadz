"use client";

import { useEffect, useMemo, useState } from "react";
import { useParams, useRouter } from "next/navigation";
import { Heart, MessageCircle, Send, Pin, Trash2 } from "lucide-react";
import type { Comment, VideoPost } from "@/types";
import { formatCount } from "@/utils/format";
import { Avatar } from "@/components/ui/Avatar";
import { VirtualList } from "@/components/ui/VirtualList";
import { useToast } from "@/components/ui/Toast";
import { TopBar } from "@/components/ui/TopBar";
import { cn } from "@/utils/cn";
import { apiComment, apiVideo } from "@/features/feed/mappers";

type Sort = "top" | "newest";

export default function CommentsPage() {
  const params = useParams<{ id: string }>();
  const id = params?.id ?? "";
  const router = useRouter();
  const { toast } = useToast();

  const [video, setVideo] = useState<VideoPost | null>(null);
  const [comments, setComments] = useState<Comment[]>([]);
  const [loading, setLoading] = useState(true);
  const [currentUserId, setCurrentUserId] = useState<string | null>(null);

  useEffect(() => {
    fetch("/api/me")
      .then((r) => (r.ok ? r.json() : null))
      .then((j) => setCurrentUserId(j?.user?.id ?? null))
      .catch(() => {});
  }, []);

  useEffect(() => {
    if (!id) return;
    let cancelled = false;
    Promise.all([
      fetch(`/api/videos/${id}`).then((r) => (r.ok ? r.json() : null)),
      fetch(`/api/videos/${id}/comments`).then((r) => (r.ok ? r.json() : null)),
    ])
      .then(([videoJson, commentsJson]) => {
        if (cancelled) return;
        const v = videoJson?.video ? apiVideo(videoJson.video) : null;
        setVideo(v);
        const creatorId = v?.creator.id ?? "";
        setComments(
          (commentsJson?.comments ?? []).map((c: any) =>
            apiComment({ ...c, isCreator: !!creatorId && c.user?.id === creatorId })
          )
        );
      })
      .catch(() => {})
      .finally(() => {
        if (!cancelled) setLoading(false);
      });
    return () => {
      cancelled = true;
    };
  }, [id]);

  const creatorName = video?.creator.displayName ?? "";

  const [posted, setPosted] = useState<Comment[]>([]);
  const [draft, setDraft] = useState("");
  const [sort, setSort] = useState<Sort>("top");
  const [replyTo, setReplyTo] = useState<string | null>(null);

  const { pinned, rest } = useMemo(() => {
    const all = [...posted, ...comments];
    const p = all.find((c) => c.isCreator);
    const remaining = all.filter((c) => c.id !== p?.id);
    if (sort === "top") {
      remaining.sort((a, b) => b.likes - a.likes);
    } else {
      remaining.sort((a, b) => recencyScore(b.createdAt) - recencyScore(a.createdAt));
    }
    return { pinned: p, rest: remaining };
  }, [posted, comments, sort]);

  const total = rest.length + (pinned ? 1 : 0);

  const submit = async () => {
    const body = draft.trim();
    if (!body) return;
    setPosted((prev) => [
      {
        id: `local-${Date.now()}`,
        author: { name: "You", handle: "you", avatarUrl: "" },
        body: replyTo ? `@${replyTo} ${body}` : body,
        likes: 0,
        createdAt: "now",
      },
      ...prev,
    ]);
    setDraft("");
    setReplyTo(null);
    if (id) {
      try {
        await fetch(`/api/videos/${id}/comments`, {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ text: body }),
        });
      } catch {
        // optimistic entry already shown
      }
    }
    toast("Comment posted");
  };

  const startReply = (handle: string) => {
    setReplyTo(handle);
    setDraft((d) => (d.startsWith(`@${handle} `) ? d : `@${handle} ${d}`));
  };

  const deleteComment = async (commentId: string) => {
    try {
      const res = await fetch(`/api/videos/${id}/comments/${encodeURIComponent(commentId)}`, {
        method: "DELETE",
      });
      if (!res.ok) throw new Error("failed");
      setComments((prev) => prev.filter((c) => c.id !== commentId));
      setPosted((prev) => prev.filter((c) => c.id !== commentId));
      toast("Comment deleted");
    } catch {
      toast("Could not delete comment");
    }
  };

  return (
    <main className="flex min-h-[100dvh] flex-col pb-[calc(76px+env(safe-area-inset-bottom))]">
      <TopBar
        title={`Comments ${total}`}
        showBack
        onBack={() => router.back()}
        right={
          <div className="flex items-center gap-1 rounded-full bg-surface-2 p-1">
            {(
              [
                { id: "top", label: "Top" },
                { id: "newest", label: "Newest" },
              ] as const
            ).map((o) => {
              const active = sort === o.id;
              return (
                <button
                  key={o.id}
                  type="button"
                  onClick={() => setSort(o.id)}
                  aria-pressed={active}
                  className={cn(
                    "rounded-full px-3 py-1 text-caption transition-colors duration-state ease-calm",
                    active ? "bg-white font-semibold text-black" : "text-ink-3 hover:text-ink-2"
                  )}
                >
                  {o.label}
                </button>
              );
            })}
          </div>
        }
      />

      <div className="flex min-h-0 flex-1 flex-col px-4 py-4">
        {loading ? (
          <div className="flex items-center justify-center py-24 text-caption text-ink-3">
            Loadingâ€¦
          </div>
        ) : total === 0 ? (
          <div className="flex flex-col items-center justify-center py-24 text-center">
            <div className="flex h-14 w-14 items-center justify-center rounded-full bg-surface-2 text-ink-3">
              <MessageCircle size={24} strokeWidth={1.75} />
            </div>
            <p className="mt-4 text-headline">No comments yet</p>
            <p className="mt-1 text-body text-ink-3">Be the first to share your thoughts.</p>
          </div>
        ) : (
          <>
            {pinned && (
              <section aria-label="Pinned comment">
                <div className="mb-2 flex items-center gap-1.5 text-micro text-ink-3">
                  <Pin size={11} strokeWidth={2} />
                  Pinned by creator
                </div>
                <div className="rounded-rlg border border-line bg-surface p-3">
                  <CommentRow comment={pinned} creatorName={creatorName} onReply={startReply} currentUserId={currentUserId} onDelete={deleteComment} />
                </div>
              </section>
            )}
            <div className="min-h-0 flex-1">
              <VirtualList
                items={rest}
                rowKey={(c) => c.id}
                estimateSize={84}
                height="100%"
                rowClassName="pb-5"
                renderItem={(c) => (
                  <CommentRow comment={c} creatorName={creatorName} onReply={startReply} currentUserId={currentUserId} onDelete={deleteComment} />
                )}
              />
            </div>
          </>
        )}
      </div>

      <div
        className="fixed inset-x-0 bottom-0 z-header border-t border-line bg-bg px-3 pt-2.5"
        style={{ paddingBottom: "calc(10px + env(safe-area-inset-bottom) + 76px)" }}
      >
        <div className="mx-auto max-w-[480px]">
          {replyTo && (
            <div className="mb-2 flex items-center justify-between rounded-rmd bg-surface-2 px-3 py-1.5">
              <span className="text-caption text-ink-2">
                Replying to <span className="font-semibold text-ink">@{replyTo}</span>
              </span>
              <button
                type="button"
                onClick={() => setReplyTo(null)}
                className="text-caption text-ink-3 hover:text-ink"
              >
                Cancel
              </button>
            </div>
          )}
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
                "flex h-11 w-11 items-center justify-center rounded-full transition-colors duration-state ease-calm disabled:opacity-30",
                draft.trim() ? "text-ink hover:bg-surface-2" : "text-ink-3"
              )}
            >
              <Send size={17} strokeWidth={1.75} />
            </button>
          </div>
        </div>
      </div>
    </main>
  );
}

function recencyScore(createdAt: string): number {
  if (createdAt === "now") return Number.MAX_SAFE_INTEGER;
  const match = createdAt.match(/(\d+)\s*([smhd])/);
  if (!match) return 0;
  const n = Number(match[1]);
  const unit = match[2];
  const seconds = unit === "s" ? n : unit === "m" ? n * 60 : unit === "h" ? n * 3600 : n * 86400;
  return -seconds;
}

function CommentRow({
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
    <div className="flex gap-3">
      <Avatar src={comment.author.avatarUrl} alt={comment.author.name} size={32} />
      <div className="min-w-0 flex-1">
        <div className="flex items-center gap-1">
          <span className="text-caption font-medium text-ink">{comment.author.name}</span>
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
            aria-pressed={liked}
            aria-label={`Like comment, ${formatCount(comment.likes)} likes`}
            className="flex items-center gap-1 text-caption text-ink-3 transition-colors duration-state ease-calm hover:text-ink-2"
          >
            <Heart
              size={12}
              strokeWidth={1.75}
              fill={liked ? "currentColor" : "none"}
              className={liked ? "text-like" : ""}
            />
            <span className="tabular-nums">{formatCount(comment.likes + (liked ? 1 : 0))}</span>
          </button>
          <button
            type="button"
            onClick={() => onReply(comment.author.handle)}
            className="text-caption text-ink-3 transition-colors duration-state ease-calm hover:text-ink-2"
          >
            Reply
          </button>
          {isMine && (
            <button
              type="button"
              onClick={() => onDelete(comment.id)}
              aria-label="Delete comment"
              className="ml-auto flex items-center gap-1 text-caption text-ink-3 transition-colors duration-state ease-calm hover:text-like"
            >
              <Trash2 size={12} strokeWidth={1.75} />
              Delete
            </button>
          )}
        </div>
      </div>
    </div>
  );
}
