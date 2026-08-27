"use client";

import { useEffect, useMemo, useState } from "react";
import { useParams, useRouter } from "next/navigation";
import { Heart, MessageCircle, Send, Pin, Trash2 } from "lucide-react";
import type { Comment, VideoPost } from "@/types";
import { formatCount } from "@/utils/format";
import { Avatar } from "@/components/ui/Avatar";
import { VirtualList } from "@/components/ui/VirtualList";
import { useToast } from "@/components/ui/Toast";
import { apiComment, apiVideo } from "@/features/feed/mappers";
import "@/features/video/video.css";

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
      } catch {}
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
    <div className="vp-cm-root">
      <header className="vp-cm-topbar">
        <span className="vp-cm-topbar-left">
          <button
            type="button"
            onClick={() => router.back()}
            aria-label="Back"
            style={{
              display: "flex",
              alignItems: "center",
              justifyContent: "center",
              width: 44,
              height: 44,
              border: 0,
              borderRadius: 999,
              background: "transparent",
              color: "rgba(244,245,247,.72)",
              cursor: "pointer",
            }}
          >
            <svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2"><path d="M15 18l-6-6 6-6" /></svg>
          </button>
          <span className="vp-cm-title">Comments {total}</span>
        </span>
        <span className="vp-cm-sort">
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
                className={`vp-cm-sortbtn ${active ? "vp-cm-sortbtn--active" : ""}`}
              >
                {o.label}
              </button>
            );
          })}
        </span>
      </header>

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
                  <CommentRow comment={pinned} creatorName={creatorName} onReply={startReply} currentUserId={currentUserId} onDelete={deleteComment} />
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
                  <CommentRow comment={c} creatorName={creatorName} onReply={startReply} currentUserId={currentUserId} onDelete={deleteComment} />
                )}
              />
            </div>
          </>
        )}
      </div>

      <div className="vp-cm-composer-wrap">
        <div className="vp-cm-composer-inner">
          {replyTo && (
            <div className="vp-cm-replybar">
              <span>
                Replying to <strong>@{replyTo}</strong>
              </span>
              <button type="button" onClick={() => setReplyTo(null)}>
                Cancel
              </button>
            </div>
          )}
          <div className="vp-cm-composer">
            <input
              value={draft}
              onChange={(e) => setDraft(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === "Enter") submit();
              }}
              placeholder="Add a comment..."
              className="vp-cm-input"
              aria-label="Comment input"
            />
            <button
              type="button"
              onClick={submit}
              disabled={!draft.trim()}
              aria-label="Post comment"
              className="vp-cm-send"
            >
              <Send size={17} strokeWidth={1.75} />
            </button>
          </div>
        </div>
      </div>
    </div>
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
        </span>
      </div>
    </div>
  );
}
