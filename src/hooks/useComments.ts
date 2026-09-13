"use client";

import { useCallback, useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { useToast } from "@/components/ui/Toast";
import { useLiveTable, useOnLive, useThrottledLive } from "@/lib/realtime";

export type EngagementComment = {
  id: string;
  text: string;
  createdAt: string;
  user: {
    id: string | null;
    name: string | null;
    username: string | null;
    image: string | null;
  };
  isCreator?: boolean;
};

export type CommentPostResult =
  | { ok: true; comment: EngagementComment }
  | { ok: false; reason: "unauthorized" | "forbidden" | "error"; message?: string };

/**
 * Unified comment layer — the single posting path for BOTH the feed comments
 * sheet and the /video/[id]/comments page. Server response is the only source
 * of truth: no fake optimistic inserts, no success toast on failure.
 */
export function useComments(videoId: string) {
  const router = useRouter();
  const { toast } = useToast();
  const [comments, setComments] = useState<EngagementComment[] | null>(null);
  const [loadError, setLoadError] = useState(false);
  const [sending, setSending] = useState(false);

  const reload = useCallback(async () => {
    setLoadError(false);
    try {
      const res = await fetch(`/api/videos/${encodeURIComponent(videoId)}/comments?limit=50`);
      if (!res.ok) throw new Error("Failed");
      const data: { comments?: EngagementComment[] } = await res.json();
      setComments(data.comments ?? []);
    } catch {
      setComments((prev) => {
        if (prev === null) setLoadError(true);
        return prev;
      });
    }
  }, [videoId]);

  useEffect(() => {
    setComments(null);
    setLoadError(false);
    void reload();
  }, [reload]);

  const throttledReload = useThrottledLive(reload, 15_000);

  // Someone else commented while this sheet is open — pull it in live.
  // Skipped mid-post so the optimistic pending row never flickers.
  useLiveTable({
    table: "Comment",
    event: "INSERT",
    filter: `videoId=eq.${videoId}`,
    onEvent: () => {
      if (!sending) throttledReload();
    },
  });

  // Reconnect gaps close when the app returns to a live state.
  useOnLive(() => throttledReload());

  const postComment = useCallback(
    async (text: string): Promise<CommentPostResult> => {
      const trimmed = text.trim();
      if (!trimmed || sending) return { ok: false, reason: "error", message: "Empty comment" };
      setSending(true);
      try {
        const res = await fetch(`/api/videos/${encodeURIComponent(videoId)}/comments`, {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ text: trimmed }),
        });
        if (res.status === 401) {
          return { ok: false, reason: "unauthorized" };
        }
        if (res.status === 403) {
          const data = await res.json().catch(() => null);
          return { ok: false, reason: "forbidden", message: data?.error ?? "Comments are turned off for this video" };
        }
        const data = await res.json().catch(() => null);
        if (!res.ok || !data?.comment) {
          return { ok: false, reason: "error", message: typeof data?.error === "string" ? data.error : "Couldn't post comment" };
        }
        const comment = data.comment as EngagementComment;
        setComments((prev) => [comment, ...(prev ?? [])]);
        return { ok: true, comment };
      } catch {
        return { ok: false, reason: "error", message: "Couldn't post comment" };
      } finally {
        setSending(false);
      }
    },
    [videoId, sending]
  );

  const deleteComment = useCallback(
    async (commentId: string): Promise<boolean> => {
      try {
        const res = await fetch(
          `/api/videos/${encodeURIComponent(videoId)}/comments/${encodeURIComponent(commentId)}`,
          { method: "DELETE" }
        );
        if (res.status === 401) {
          const current = typeof window !== "undefined"
            ? window.location.pathname + window.location.search
            : `/video/${videoId}`;
          router.push(`/login?redirect=${encodeURIComponent(current)}`);
          return false;
        }
        if (!res.ok) {
          toast("Could not delete comment", "error");
          return false;
        }
        setComments((prev) => (prev ?? []).filter((c) => c.id !== commentId));
        toast("Comment deleted");
        return true;
      } catch {
        toast("Could not delete comment", "error");
        return false;
      }
    },
    [videoId, router, toast]
  );

  return { comments, loadError, sending, postComment, deleteComment, reload };
}
