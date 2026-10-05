import { useCallback, useEffect, useRef, useState } from "react";
import type { FeedVideo } from "@/features/feed/FeedDataSource";
import { recordLiked } from "@/lib/pwa/engagement";
import {
  getFollow,
  seedFollowStore,
  setFollowOptimistic,
  setFollowConfirmed,
  setFollowReverted,
  subscribeFollow,
} from "@/lib/follow-store";
import { useOptionalToast } from "@/components/ui/Toast";

export type FeedAuthState = "LOADING" | "ANONYMOUS" | "AUTHENTICATED";

export type FeedIntent = "like" | "save" | "follow" | "comment" | "share" | "upload" | "report";

export type FeedEventType =
  | "view"
  | "like"
  | "save"
  | "share"
  | "comment"
  | "follow"
  | "progress"
  | "product_open"
  | "store_click"
  | "profile_visit"
  | "product_impression"
  | "coupon_copy";

export function sendFeedEvents(
  events: Array<{ type: FeedEventType; targetId: string; meta?: Record<string, unknown> }>
) {
  if (typeof fetch === "undefined") return;
  queue.push(
    ...events.map((event) => ({
      type: event.type,
      targetId: event.targetId,
      meta: event.meta,
      at: Date.now(),
    }))
  );
  if (!timer) {
    timer = setTimeout(flushQueue, 5000);
  }
  if (queue.length >= 20) flushQueue();
}

let queue: Array<{ type: FeedEventType; targetId: string; meta?: Record<string, unknown>; at: number }> = [];
let timer: ReturnType<typeof setTimeout> | null = null;

if (typeof window !== "undefined") {
  window.addEventListener("pagehide", () => {
    if (queue.length > 0) flushQueue();
  });
}

function flushQueue() {
  if (timer) {
    clearTimeout(timer);
    timer = null;
  }
  if (queue.length === 0) return;
  if (typeof fetch === "undefined") return;
  const events = queue;
  queue = [];
  fetch("/api/events/batch", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ events }),
    keepalive: true,
  }).catch(() => {});
}

export type VideoInteractionState = {
  liked: boolean;
  likeCount: number;
  saved: boolean;
  saveCount: number;
  commentCount: number;
};

export type CreatorInteractionState = {
  following: boolean;
  followerCount: number;
};

type VideoOverride = Partial<VideoInteractionState>;

export type FeedInteractions = {
  getVideoState: (video: FeedVideo) => VideoInteractionState;
  getCreatorState: (video: FeedVideo) => CreatorInteractionState;
  toggleLike: (video: FeedVideo) => void;
  toggleSave: (video: FeedVideo) => void;
  toggleFollow: (video: FeedVideo) => void;
  shareVideo: (video: FeedVideo) => void;
  registerComment: (videoId: string) => void;
};

export function useFeedInteractions(options: {
  authState: FeedAuthState;
  onRequireAuth: (intent: FeedIntent, videoId?: string) => void;
}): FeedInteractions {
  const { authState, onRequireAuth } = options;
  const toast = useOptionalToast()?.toast;
  const [videoOverrides, setVideoOverrides] = useState<Record<string, VideoOverride>>({});
  const [, setFollowVersion] = useState(0);
  const pendingLike = useRef<Set<string>>(new Set());
  const pendingSave = useRef<Set<string>>(new Set());

  useEffect(() => {
    return subscribeFollow(() => setFollowVersion((v) => v + 1));
  }, []);

  const getVideoState = useCallback(
    (video: FeedVideo): VideoInteractionState => {
      const override = videoOverrides[video.id];
      return {
        liked: override?.liked ?? video.isLiked,
        likeCount: override?.likeCount ?? video.likeCount,
        saved: override?.saved ?? video.isSaved,
        saveCount: override?.saveCount ?? video.saveCount,
        commentCount: override?.commentCount ?? video.commentCount,
      };
    },
    [videoOverrides]
  );

  const getCreatorState = useCallback(
    (video: FeedVideo): CreatorInteractionState => {
      const stored = getFollow(video.creator.id);
      return {
        following: stored ? stored.following : video.creator.isFollowing,
        followerCount: stored ? stored.followerCount : video.creator.followerCount,
      };
    },
    []
  );

  const toggleLike = useCallback(
    (video: FeedVideo) => {
      const current = getVideoState(video);
      if (authState !== "AUTHENTICATED") {
        onRequireAuth("like", video.id);
        return;
      }
      if (pendingLike.current.has(video.id)) return;
      pendingLike.current.add(video.id);
      const next = !current.liked;
      setVideoOverrides((prev) => ({
        ...prev,
        [video.id]: {
          ...prev[video.id],
          liked: next,
          likeCount: Math.max(0, current.likeCount + (next ? 1 : -1)),
        },
      }));
      sendFeedEvents([{ type: "like", targetId: video.id, meta: { liked: next } }]);
      if (next) recordLiked();
      let authPrompted = false;
      fetch(`/api/videos/${video.id}/like`, { method: "POST" })
        .then(async (res) => {
          if (res.status === 401) {
            authPrompted = true;
            onRequireAuth("like", video.id);
            throw new Error("Unauthorized");
          }
          if (!res.ok) throw new Error("Failed");
          return res.json();
        })
        .then((data: { liked?: boolean; likeCount?: number }) => {
          if (typeof data.liked === "boolean" && data.liked !== next) {
            setVideoOverrides((prev) => ({
              ...prev,
              [video.id]: {
                ...prev[video.id],
                liked: data.liked,
                likeCount:
                  typeof data.likeCount === "number"
                    ? data.likeCount
                    : Math.max(0, current.likeCount + (data.liked ? 1 : -1)),
              },
            }));
          }
        })
        .catch(() => {
          setVideoOverrides((prev) => ({
            ...prev,
            [video.id]: {
              ...prev[video.id],
              liked: current.liked,
              likeCount: current.likeCount,
            },
          }));
          if (!authPrompted) toast?.("Failed to update like", "error");
        })
        .finally(() => {
          pendingLike.current.delete(video.id);
        });
    },
    [authState, getVideoState, onRequireAuth, toast]
  );

  const toggleSave = useCallback(
    (video: FeedVideo) => {
      const current = getVideoState(video);
      if (authState !== "AUTHENTICATED") {
        onRequireAuth("save", video.id);
        return;
      }
      if (pendingSave.current.has(video.id)) return;
      pendingSave.current.add(video.id);
      const next = !current.saved;
      setVideoOverrides((prev) => ({
        ...prev,
        [video.id]: {
          ...prev[video.id],
          saved: next,
          saveCount: Math.max(0, current.saveCount + (next ? 1 : -1)),
        },
      }));
      sendFeedEvents([{ type: "save", targetId: video.id, meta: { saved: next } }]);
      let authPrompted = false;
      fetch(`/api/videos/${video.id}/save`, { method: "POST" })
        .then(async (res) => {
          if (res.status === 401) {
            authPrompted = true;
            onRequireAuth("save", video.id);
            throw new Error("Unauthorized");
          }
          if (!res.ok) throw new Error("Failed");
          return res.json();
        })
        .then((data: { saved?: boolean; saveCount?: number }) => {
          if (typeof data.saved === "boolean" && data.saved !== next) {
            setVideoOverrides((prev) => ({
              ...prev,
              [video.id]: {
                ...prev[video.id],
                saved: data.saved,
                saveCount:
                  typeof data.saveCount === "number"
                    ? data.saveCount
                    : Math.max(0, current.saveCount + (data.saved ? 1 : -1)),
              },
            }));
          }
        })
        .catch(() => {
          setVideoOverrides((prev) => ({
            ...prev,
            [video.id]: {
              ...prev[video.id],
              saved: current.saved,
              saveCount: current.saveCount,
            },
          }));
          if (!authPrompted) toast?.("Failed to update save", "error");
        })
        .finally(() => {
          pendingSave.current.delete(video.id);
        });
    },
    [authState, getVideoState, onRequireAuth, toast]
  );

  const toggleFollow = useCallback(
    (video: FeedVideo) => {
      const creator = video.creator;
      const current = getCreatorState(video);
      if (authState !== "AUTHENTICATED") {
        onRequireAuth("follow", video.id);
        return;
      }
      const next = !current.following;
      const optimistic = setFollowOptimistic(creator.id, next, current.followerCount);
      sendFeedEvents([
        { type: "follow", targetId: creator.id, meta: { following: next, videoId: video.id } },
      ]);
      let authPrompted = false;
      fetch(`/api/users/${creator.id}/follow`, { method: "POST" })
        .then(async (res) => {
          if (res.status === 401) {
            authPrompted = true;
            onRequireAuth("follow", video.id);
            throw new Error("Unauthorized");
          }
          if (!res.ok) throw new Error("Failed");
          return res.json();
        })
        .then((data: { following?: boolean }) => {
          if (typeof data.following === "boolean" && data.following !== next) {
            setFollowConfirmed(creator.id, data.following, current.followerCount);
          } else {
            setFollowConfirmed(creator.id, next);
          }
        })
        .catch(() => {
          setFollowReverted(creator.id, current.following, current.followerCount);
          if (!authPrompted) toast?.("Failed to update follow", "error");
        });
    },
    [authState, getCreatorState, onRequireAuth, toast]
  );

  const shareVideo = useCallback(
    (video: FeedVideo) => {
      const origin = typeof window !== "undefined" ? window.location.origin : "";
      const url = origin ? `${origin}/video/${video.id}` : `/video/${video.id}`;
      const nav = typeof navigator !== "undefined" ? navigator : undefined;
      const copy = () => nav?.clipboard?.writeText(url).catch(() => {});
      const share = nav && typeof nav.share === "function" ? nav.share.bind(nav) : undefined;
      sendFeedEvents([
        { type: "share", targetId: video.id, meta: { channel: share ? "device" : "copy" } },
      ]);
      let shareTitle = video.title || "Getnayi video";
      try {
        const { buildShareContext } = require("@/lib/shareCopy");
        const ctx = buildShareContext(video, url);
        shareTitle = ctx.context ? `${ctx.context} — ${ctx.title}` : ctx.title;
      } catch {}
      if (share) {
        share({ title: shareTitle, text: shareTitle, url }).catch(copy);
        return;
      }
      copy();
    },
    []
  );

  const registerComment = useCallback((videoId: string) => {
    setVideoOverrides((prev) => {
      const override = prev[videoId] ?? {};
      return {
        ...prev,
        [videoId]: {
          ...override,
          commentCount: (override.commentCount ?? 0) + 1,
        },
      };
    });
    sendFeedEvents([{ type: "comment", targetId: videoId }]);
  }, []);

  return {
    getVideoState,
    getCreatorState,
    toggleLike,
    toggleSave,
    toggleFollow,
    shareVideo,
    registerComment,
  };
}
