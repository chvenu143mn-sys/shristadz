"use client";

import { useEffect, useMemo, useState } from "react";
import { useParams, useRouter } from "next/navigation";
import type { Comment, VideoPost } from "@/types";
import { useToast } from "@/lib/ui/Toast";
import { useComments } from "@/hooks/useComments";
import { useBack } from "@/hooks/useBack";
import { CommentsTopbar } from "./parts/CommentsTopbar";
import { CommentsBody } from "./parts/CommentsBody";
import { CommentsComposer } from "./parts/CommentsComposer";
import "@/features/video/video.css";
import { colors } from "@/design-system";

export type Sort = "top" | "newest";

function isoToAgo(iso: string): string {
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
  if (days < 30) return `${Math.floor(days / 7)}w`;
  return `${Math.floor(days / 30)}mo`;
}

export function CommentsClient() {
  const params = useParams<{ id: string }>();
  const id = params?.id ?? "";
  const router = useRouter();
  const goBack = useBack();
  const { toast } = useToast();

  const [video, setVideo] = useState<VideoPost | null>(null);
  const [currentUserId, setCurrentUserId] = useState<string | null>(null);
  const {
    comments,
    loadError,
    sending,
    postComment,
    deleteComment,
    reload,
    nextCursor,
    loadingMore,
    moreError,
    loadMore,
  } = useComments(id);

  useEffect(() => {
    fetch("/api/me")
      .then((r) => (r.ok ? r.json() : null))
      .then((j) => setCurrentUserId(j?.user?.id ?? null))
      .catch(() => {});
  }, []);

  useEffect(() => {
    if (!id) return;
    let cancelled = false;
    fetch(`/api/videos/${id}`)
      .then((r) => (r.ok ? r.json() : null))
      .then((j) => {
        if (cancelled) return;
        const raw = j?.video;
        if (!raw) return;
        setVideo({
          id: raw.id,
          creator: raw.creator,
          product: raw.product,
          caption: raw.caption ?? "",
          videoUrl: raw.videoUrl ?? "",
          posterUrl: raw.thumbnailUrl ?? "",
          likes: raw.likeCount || 0,
          comments: raw.commentCount || 0,
          shares: raw.shareCount || 0,
          saves: raw.saveCount || 0,
          liked: !!raw.isLiked,
          saved: !!raw.isSaved,
          disclosure: raw.disclosure ?? null,
          music: "",
          category: raw.category ?? "",
          createdAt: raw.createdAt ?? "",
        } as unknown as VideoPost);
      })
      .catch(() => {});
    return () => {
      cancelled = true;
    };
  }, [id]);

  const creatorName = video?.creator?.displayName ?? "Deleted user";
  const creatorId = video?.creator?.id ?? "";

  const mapped = useMemo<Comment[]>(() => {
    return (comments ?? []).map((c) => {
      const user = c.user ?? null;
      const name = user?.name || user?.username || "Deleted user";
      const handle = user?.username || name.toLowerCase().replace(/\s+/g, "_");
      const isCreator = !!creatorId && user?.id === creatorId;
      return {
        id: c.id,
        author: { name, handle, avatarUrl: user?.image ?? "" },
        authorId: user?.id ?? undefined,
        body: c.text,
        likes: typeof c.likeCount === "number" ? c.likeCount : 0,
        createdAt: isoToAgo(c.createdAt),
        isCreator,
      };
    });
  }, [comments, creatorId]);

  const [draft, setDraft] = useState("");
  const [sort, setSort] = useState<Sort>("top");
  const [replyTo, setReplyTo] = useState<string | null>(null);
  const [postError, setPostError] = useState<string | null>(null);
  const [postedCount, setPostedCount] = useState(0);

  const { pinned, rest } = useMemo(() => {
    const p = mapped.find((c) => c.isCreator);
    const remaining = mapped.filter((c) => c.id !== p?.id);
    if (sort === "top") {
      remaining.sort((a, b) => b.likes - a.likes);
    } else {
      remaining.sort((a, b) => recencyScore(b.createdAt) - recencyScore(a.createdAt));
    }
    return { pinned: p, rest: remaining };
  }, [mapped, sort]);

  const total = rest.length + (pinned ? 1 : 0);
  const displayTotal = total > 0 ? total : postedCount;

  const submit = async () => {
    const body = draft.trim();
    if (!body || sending) return;
    setPostError(null);
    const result = await postComment(replyTo ? `@${replyTo} ${body}` : body);
    if (result.ok) {
      setDraft("");
      setReplyTo(null);
      setPostedCount((n) => n + 1);
      toast("Comment posted");
      return;
    }
    if (result.reason === "unauthorized") {
      const current = window.location.pathname + window.location.search;
      router.push(`/login?redirect=${encodeURIComponent(current)}`);
      return;
    }
    setPostError(result.message ?? "Couldn't post comment");
  };

  const startReply = (handle: string) => {
    setReplyTo(handle);
    setDraft((d) => (d.startsWith(`@${handle} `) ? d : `@${handle} ${d}`));
  };

  const handleDelete = async (commentId: string) => {
    await deleteComment(commentId);
  };

  return (
    <div className="vp-cm-root">
      <CommentsTopbar
        onBack={goBack}
        total={displayTotal}
        sort={sort}
        onSortChange={setSort}
      />
      <CommentsBody
        loading={comments === null && !loadError}
        error={loadError}
        onRetry={reload}
        total={displayTotal}
        pinned={pinned}
        rest={rest}
        creatorName={creatorName}
        currentUserId={currentUserId}
        onReply={startReply}
        onDelete={handleDelete}
        hasMore={nextCursor !== null}
        loadingMore={loadingMore}
        moreError={moreError}
        onLoadMore={loadMore}
      />
      {postError && (
        <div className="vp-cm-composer-wrap" style={{ paddingTop: 0 }}>
          <div className="vp-cm-composer-inner">
            <p style={{ margin: "0 0 8px", fontSize: 12.5, color: colors.error }}>{postError}</p>
          </div>
        </div>
      )}
      <CommentsComposer
        replyTo={replyTo}
        draft={draft}
        onDraftChange={setDraft}
        onSubmit={submit}
        onCancelReply={() => setReplyTo(null)}
        disabled={sending}
      />
    </div>
  );
}

export function recencyScore(createdAt: string): number {
  if (createdAt === "now") return Number.MAX_SAFE_INTEGER;
  const match = createdAt.match(/(\d+)\s*(mo|y|w|s|m|h|d)/);
  if (!match) return 0;
  const n = Number(match[1]);
  const unit = match[2];
  if (!Number.isFinite(n)) return 0;
  const seconds =
    unit === "s" ? n
    : unit === "m" ? n * 60
    : unit === "h" ? n * 3600
    : unit === "d" ? n * 86400
    : unit === "w" ? n * 604800
    : unit === "mo" ? n * 2592000
    : unit === "y" ? n * 31536000
    : NaN;
  if (!Number.isFinite(seconds)) return 0;
  return -seconds;
}
