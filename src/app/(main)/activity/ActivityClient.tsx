"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { useBack } from "@/hooks/useBack";
import { Bell, CheckCheck, Heart, MessageCircle, UserPlus, MessageSquareQuote, Scale, ChevronLeft } from "lucide-react";
import { Avatar } from "@/lib/ui/Avatar";
import { timeAgo } from "@/utils/format";
import { useFollow } from "@/hooks/useFollow";
import { useToast } from "@/lib/ui/Toast";
import { useLiveTable, useOnLive, useThrottledLive } from "@/lib/realtime";
import { ActivityGuestCard } from "./ActivityGuestCard";
import "@/features/operate/operate.css";

export type NotificationKind = "like" | "comment" | "follow" | "mention" | "legal" | "system";

export type NotificationItem = {
  id: string;
  kind: NotificationKind;
  title: string;
  body?: string;
  createdAt: string;
  isRead: boolean;
  href?: string;
  actor?: {
    id: string;
    username?: string | null;
    name?: string | null;
    image?: string | null;
    isVerified?: boolean;
  } | null;
  video?: {
    id: string;
    thumbnailUrl?: string | null;
  } | null;
};

const PAGE_SIZE = 30;

const iconFor = {
  like: { Icon: Heart, className: "ac-badge--like", fill: true },
  comment: { Icon: MessageCircle, className: "", fill: false },
  follow: { Icon: UserPlus, className: "", fill: false },
  mention: { Icon: MessageSquareQuote, className: "", fill: false },
  legal: { Icon: Scale, className: "", fill: false },
  system: { Icon: Bell, className: "", fill: false },
} as const;

export function ActivityClient({ initial, initialNextCursor, userId }: { initial: NotificationItem[]; initialNextCursor?: string; userId: string | null }) {
  const router = useRouter();
  const goBack = useBack();
  const [items, setItems] = useState<NotificationItem[]>(initial);
  const [nextCursor, setNextCursor] = useState<string | undefined>(initialNextCursor);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState(false);
  const sentinelRef = useRef<HTMLDivElement | null>(null);
  const loadMoreAbort = useRef<AbortController | null>(null);
  const refreshAbort = useRef<AbortController | null>(null);
  const { toast } = useToast();

  useEffect(() => {
    return () => {
      loadMoreAbort.current?.abort();
      refreshAbort.current?.abort();
    };
  }, []);

  const loadMore = useCallback(async () => {
    if (loading || !nextCursor) return;
    loadMoreAbort.current?.abort();
    const controller = new AbortController();
    loadMoreAbort.current = controller;
    setLoading(true);
    setError(false);
    try {
      const res = await fetch(
        `/api/notifications?enriched=1&limit=${PAGE_SIZE}&cursor=${encodeURIComponent(nextCursor)}`,
        { signal: controller.signal }
      );
      if (controller.signal.aborted) return;
      if (!res.ok) throw new Error("failed");
      const data = await res.json();
      if (controller.signal.aborted) return;
      const incoming: NotificationItem[] = data.notifications ?? [];
      setItems((prev) => {
        const seen = new Set(prev.map((n) => n.id));
        return [...prev, ...incoming.filter((n) => !seen.has(n.id))];
      });
      setNextCursor(data.nextCursor ?? undefined);
    } catch {
      if (controller.signal.aborted) return;
      setError(true);
    } finally {
      if (!controller.signal.aborted) setLoading(false);
    }
  }, [loading, nextCursor]);

  // New arrivals land at the top without losing scroll position.
  const refresh = useCallback(async () => {
    refreshAbort.current?.abort();
    const controller = new AbortController();
    refreshAbort.current = controller;
    try {
      const res = await fetch(`/api/notifications?enriched=1&limit=${PAGE_SIZE}`, {
        signal: controller.signal,
      });
      if (controller.signal.aborted) return;
      if (!res.ok) return;
      const data = await res.json();
      if (controller.signal.aborted) return;
      const incoming: NotificationItem[] = data.notifications ?? [];
      if (!Array.isArray(incoming) || incoming.length === 0) return;
      setItems((prev) => {
        const seen = new Set(prev.map((n) => n.id));
        const fresh = incoming.filter((n) => !seen.has(n.id));
        if (fresh.length === 0) return prev;
        return [...fresh, ...prev];
      });
      if (data.nextCursor) setNextCursor(data.nextCursor);
    } catch {
      // Live refresh runs on a 15s throttle: a failed poll keeps the current list untouched rather than surfacing an error on the activity tab.
    }
  }, []);

  const throttledRefresh = useThrottledLive(refresh, 15_000);

  useLiveTable({
    table: "Notification",
    event: "INSERT",
    filter: userId ? `userId=eq.${userId}` : undefined,
    enabled: userId !== null,
    onEvent: () => throttledRefresh(),
  });

  useOnLive(() => throttledRefresh());

  // Infinite scroll on sentinel
  useEffect(() => {
    const el = sentinelRef.current;
    if (!el || !nextCursor) return;
    const observer = new IntersectionObserver(
      (entries) => {
        if (entries[0]?.isIntersecting) loadMore();
      },
      { rootMargin: "300px" }
    );
    observer.observe(el);
    return () => observer.disconnect();
  }, [loadMore, nextCursor]);

  const newItems = items.filter((n) => n.isRead !== true);
  const earlierItems = items.filter((n) => n.isRead === true);

  const markAllRead = useCallback(async () => {
    const unread = items.filter((n) => n.isRead !== true);
    if (unread.length === 0) return;
    setItems((prev) => prev.map((n) => ({ ...n, isRead: true })));
    try {
      const res = await fetch("/api/notifications", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ markAllRead: true }),
      });
      if (!res.ok) throw new Error("mark-read failed");
      window.dispatchEvent(new Event("gn:notifications-read"));
    } catch {
      void refresh();
    }
  }, [items, refresh]);

  const open = (item: NotificationItem) => {
    if (item.isRead !== true) {
      // Mark as read locally immediately
      setItems((prev) => prev.map((n) => (n.id === item.id ? { ...n, isRead: true } : n)));
      // Update the newItems count by filtering
      // Note: items update will cause newItems to re-compute
      fetch("/api/notifications", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ notificationIds: [item.id] }),
      })
        .then((res) => {
          if (res.ok) {
            window.dispatchEvent(new Event("gn:notifications-read"));
          }
        })
        .catch(() => {});
    }
    router.push(`/activity/${item.id}`);
  };

  return (
    <div className="ac-root">
      <header className="ac-topbar">
        <button type="button" onClick={goBack} className="op-backbtn" aria-label="Back">
          <ChevronLeft size={22} strokeWidth={2} />
        </button>
        <h1 className="ac-topbar-title">
          Activity
          {newItems.length > 0 && (
            <span className="ac-count" aria-label={`${newItems.length} unread`}>
              {newItems.length > 99 ? "99+" : newItems.length}
            </span>
          )}
        </h1>
        {newItems.length > 0 ? (
          <button type="button" onClick={markAllRead} className="ac-markread">
            Mark all read
          </button>
        ) : (
          <span style={{ width: 44 }} aria-hidden />
        )}
      </header>

      <div className="ac-list">
         {userId === null ? (
          <ActivityGuestCard />
        ) : items.length === 0 && !loading ? (
          <div className="ac-empty">
                        <Bell size={40} strokeWidth={1.5} aria-hidden="true" className="text-ink-3" />
            <p className="ac-empty-title">No activity yet</p>
            <p className="ac-empty-sub">When creators and shoppers interact with you, it will show up here.</p>
          </div>
        ) : (
          <>
            {newItems.length > 0 && (
              <Group title="New" count={newItems.length} items={newItems} onOpen={open} />
            )}
            <Group title={earlierItems.length > 0 && newItems.length > 0 ? "Earlier" : "This month"} count={earlierItems.length} items={earlierItems} onOpen={open} />
          </>
        )}

        {loading && (
          <div>
            {[0, 1, 2].map((i) => (
              <div key={i} className="ac-skeleton">
                <div className="ac-avatar-fallback" />
                <div className="ac-body" style={{ gap: 6 }}>
                  <div className="ac-line" style={{ width: "60%" }} />
                  <div className="ac-line" style={{ width: "30%" }} />
                </div>
                <div className="ac-thumb-fallback" />
              </div>
            ))}
          </div>
        )}

        {error && (
          <div className="ac-error">
            <p className="ac-error-title">Couldn&apos;t load more</p>
            <p className="ac-error-sub">Check your connection and try again</p>
            <button type="button" className="ac-error-retry" onClick={loadMore}>
              Try again
            </button>
          </div>
        )}

        {nextCursor && !loading && !error && <div ref={sentinelRef} className="ac-sentinel">Loading more…</div>}
        {!nextCursor && items.length > 0 && (
          <div className="ac-sentinel" style={{ height: 40 }}>
            <span className="ac-sentinel-done">
              <CheckCheck size={14} strokeWidth={2} aria-hidden />
              You&apos;re all caught up
            </span>
          </div>
        )}
      </div>
    </div>
  );
}

function Group({ title, count, items, onOpen }: { title: string; count: number; items: NotificationItem[]; onOpen: (i: NotificationItem) => void }) {
  if (items.length === 0) return null;
  return (
    <section aria-label={`${title}, ${count} items`}>
      <h2 className={title === "New" ? "ac-group-head" : "ac-group-head ac-group-head--muted"}>
        {title}
        <span className="ac-group-count" aria-hidden>{count}</span>
      </h2>
      {items.map((item) => (
        <Row key={item.id} item={item} onOpen={onOpen} />
      ))}
    </section>
  );
}

function Row({ item, onOpen }: { item: NotificationItem; onOpen: (i: NotificationItem) => void }) {
  const { Icon, className, fill } = iconFor[item.kind] ?? iconFor.system;
  const actorName = item.actor?.name || item.actor?.username || item.title.split(" ")[0] || "Someone";
  const showFollowBack = item.kind === "follow" && !!item.actor?.id;
  const thumb = item.video?.thumbnailUrl;

  return (
    <div className={`ac-row ${!item.isRead ? "ac-row--unread" : ""}`}>
      <button
        type="button"
        className="ac-main"
        onClick={() => onOpen(item)}
        aria-label={item.title}
      >
        <span className="ac-avatar" aria-hidden>
          {item.actor?.image ? (
            <Avatar src={item.actor.image} alt="" size={48} />
          ) : (
            <span className="ac-avatar-fallback">{actorName.charAt(0).toUpperCase()}</span>
          )}
          <span className={`ac-badge ${className}`}>
            <Icon size={12} strokeWidth={2.2} fill={fill && item.kind === "like" ? "currentColor" : "none"} />
          </span>
        </span>

        <span className="ac-body">
          <span className={`ac-text ${item.isRead ? "ac-text--dim" : ""}`}>
            <strong>{actorName}</strong>{" "}
            {item.kind === "like" && "liked your video"}
            {item.kind === "comment" && (item.body ? `commented: ${item.body}` : "commented on your video")}
            {item.kind === "follow" && "started following you"}
            {item.kind === "mention" && "mentioned you"}
            {item.kind === "legal" && (item.title || "sent a legal update")}
            {item.kind === "system" && (item.title || "sent an update")}
          </span>
          <span className="ac-time">{timeAgo(item.createdAt)}</span>
        </span>

        {!showFollowBack && thumb && (
          // eslint-disable-next-line @next/next/no-img-element
          <img src={thumb} alt="" className="ac-thumb" loading="lazy" />
        )}
        {!showFollowBack && !thumb && (
          <span className="ac-thumb-fallback" aria-hidden>
            <Icon size={20} strokeWidth={1.75} />
          </span>
        )}
      </button>

      {showFollowBack && <FollowBackButton actorId={item.actor!.id} actorName={actorName} />}
    </div>
  );
}

function FollowBackButton({ actorId, actorName }: { actorId: string; actorName: string }) {
  const { following, toggle, busy } = useFollow(actorId);
  const { toast } = useToast();
  const handle = (e: React.MouseEvent) => {
    e.stopPropagation();
    toggle(actorName);
  };
  return (
    <button
      type="button"
      onClick={handle}
      disabled={busy}
      className={following ? "ac-follow ac-follow--following" : "ac-follow"}
      aria-pressed={following}
      aria-label={following ? `Unfollow ${actorName}` : `Follow back ${actorName}`}
    >
      {busy ? "…" : following ? "Following" : "Follow Back"}
    </button>
  );
}
