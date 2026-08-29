"use client";

import { useEffect, useMemo, useState } from "react";
import { useParams, useRouter } from "next/navigation";
import type { Comment, VideoPost } from "@/types";
import { useToast } from "@/components/ui/Toast";
import { apiComment, apiVideo } from "@/features/feed/mappers";
import { CommentsTopbar } from "./parts/CommentsTopbar";
import { CommentsBody } from "./parts/CommentsBody";
import { CommentsComposer } from "./parts/CommentsComposer";
import "@/features/video/video.css";

export type Sort = "top" | "newest";

export function CommentsClient() {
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
      <CommentsTopbar
        onBack={() => router.back()}
        total={total}
        sort={sort}
        onSortChange={setSort}
      />
      <CommentsBody
        loading={loading}
        total={total}
        pinned={pinned}
        rest={rest}
        creatorName={creatorName}
        currentUserId={currentUserId}
        onReply={startReply}
        onDelete={deleteComment}
      />
      <CommentsComposer
        replyTo={replyTo}
        draft={draft}
        onDraftChange={setDraft}
        onSubmit={submit}
        onCancelReply={() => setReplyTo(null)}
      />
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
