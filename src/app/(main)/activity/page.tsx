"use client";

import { useEffect, useState } from "react";
import { Heart, MessageCircle, UserPlus, AtSign, Bell, ChevronRight } from "lucide-react";
import { useRouter } from "next/navigation";
import { Avatar } from "@/components/ui/Avatar";
import { VerifiedBadge } from "@/components/ui/Badge";
import { cn } from "@/utils/cn";

type NotificationKind = "like" | "comment" | "follow" | "mention" | "system";

type NotificationItem = {
  id: string;
  kind: NotificationKind;
  title: string;
  body?: string;
  time: string;
  isRead: boolean;
};

const KIND_MAP: Record<string, NotificationKind> = {
  LIKE: "like",
  COMMENT: "comment",
  FOLLOW: "follow",
  MENTION: "mention",
  SYSTEM: "system",
};

function timeAgo(iso: string): string {
  const then = new Date(iso).getTime();
  if (Number.isNaN(then)) return "";
  const diff = Date.now() - then;
  const mins = Math.floor(diff / 60000);
  if (mins < 1) return "now";
  if (mins < 60) return `${mins}m`;
  const hours = Math.floor(mins / 60);
  if (hours < 24) return `${hours}h`;
  const days = Math.floor(hours / 24);
  return `${days}d`;
}

const iconFor = {
  like: { Icon: Heart, className: "text-like" },
  comment: { Icon: MessageCircle, className: "text-ink" },
  follow: { Icon: UserPlus, className: "text-ink" },
  mention: { Icon: AtSign, className: "text-ink" },
  system: { Icon: Bell, className: "text-ink" },
} as const;

export default function ActivityPage() {
  const router = useRouter();
  const [items, setItems] = useState<NotificationItem[]>([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    let cancelled = false;
    fetch("/api/notifications")
      .then((r) => (r.ok ? r.json() : null))
      .then((json) => {
        if (cancelled) return;
        setItems(
          (json?.notifications ?? []).map((n: any) => ({
            id: n.id,
            kind: KIND_MAP[n.type] ?? "system",
            title: n.title,
            body: n.body ?? "",
            time: timeAgo(n.createdAt),
            isRead: !!n.isRead,
          }))
        );
      })
      .catch(() => {})
      .finally(() => {
        if (!cancelled) setLoading(false);
      });
    return () => {
      cancelled = true;
    };
  }, []);

  const newEvents = items.filter((n) => !n.isRead);
  const earlierEvents = items.filter((n) => n.isRead);

  return (
    <main className="min-h-[100dvh] pb-[calc(76px+env(safe-area-inset-bottom))]">
      <header
        className="sticky top-0 z-30 border-b border-line bg-bg/85 backdrop-blur-xl"
        style={{ paddingTop: "env(safe-area-inset-top)" }}
      >
        <div className="px-4 pb-3 pt-4">
          <h1 className="text-display tracking-tight">Activity</h1>
        </div>
      </header>

      <div className="px-4 pt-4">
        <button
          type="button"
          onClick={() => router.push("/settings")}
          className="group flex w-full items-center justify-between gap-4 rounded-xl border border-line bg-surface p-4 transition-colors duration-state ease-calm hover:bg-white/5"
        >
          <div className="flex items-center gap-4">
            <span className="flex h-10 w-10 items-center justify-center rounded-full bg-accent/15 text-accent">
              <Bell size={20} strokeWidth={1.75} fill="currentColor" />
            </span>
            <span className="text-left">
              <span className="block text-body font-semibold">Customize Alerts</span>
              <span className="block text-caption text-ink-3">
                Manage your notification preferences
              </span>
            </span>
          </div>
          <ChevronRight size={18} strokeWidth={1.75} className="text-ink-3 transition-transform duration-state ease-calm group-hover:translate-x-0.5" />
        </button>
      </div>

      {loading ? (
        <div className="flex items-center justify-center py-24 text-caption text-ink-3">
          Loading…
        </div>
      ) : items.length === 0 ? (
        <div className="flex flex-col items-center justify-center py-24 text-center">
          <div className="flex h-14 w-14 items-center justify-center rounded-full bg-surface-2 text-ink-3">
            <Bell size={24} strokeWidth={1.75} />
          </div>
          <p className="mt-4 text-headline">No activity yet</p>
          <p className="mt-1 max-w-[240px] text-body text-ink-3">
            Likes, comments, and follows will show up here.
          </p>
        </div>
      ) : (
        <>
          <NotificationSection title="New for You" accent events={newEvents} />
          <NotificationSection title="Earlier" events={earlierEvents} />
          <div className="px-4 py-8 text-center">
            <p className="text-micro text-ink-3">That&rsquo;s everything from the last 7 days</p>
          </div>
        </>
      )}
    </main>
  );
}

function NotificationSection({
  title,
  events: items,
  accent = false,
}: {
  title: string;
  events: NotificationItem[];
  accent?: boolean;
}) {
  if (items.length === 0) return null;

  return (
    <section className="mt-5">
      <h2
        className={cn(
          "px-4 text-body font-bold",
          accent ? "text-accent" : "text-ink-3"
        )}
      >
        {title}
      </h2>
      <ul className="mt-1 divide-y divide-line">
        {items.map((e) => {
          const { Icon, className } = iconFor[e.kind];
          const unread = accent;
          return (
            <li key={e.id}>
              <div
                className={cn(
                  "flex w-full items-center gap-3 px-4 py-3.5 text-left",
                  !unread && "opacity-60 grayscale-[0.3]"
                )}
              >
                <div className="relative shrink-0">
                  <Avatar src="" alt="" size={44} />
                  <span
                    className={cn(
                      "absolute -bottom-0.5 -right-0.5 flex h-5 w-5 items-center justify-center rounded-full bg-bg",
                      className
                    )}
                  >
                    <Icon
                      size={12}
                      strokeWidth={2.4}
                      fill={e.kind === "like" ? "currentColor" : "none"}
                    />
                  </span>
                  {unread && (
                    <span className="absolute -right-0.5 -top-0.5 h-2 w-2 rounded-full bg-accent" />
                  )}
                </div>

                <div className="min-w-0 flex-1">
                  <p className="text-body leading-snug">
                    <span className="font-semibold text-ink">{e.title}</span>
                  </p>
                  {e.body && (
                    <p className="mt-0.5 line-clamp-2 text-caption text-ink-3">{e.body}</p>
                  )}
                  <span className="text-micro text-ink-3">{e.time}</span>
                </div>

                {e.kind === "follow" && unread ? (
                  <span className="shrink-0 rounded-full bg-accent px-4 py-1.5 text-label font-medium text-white">
                    Follow Back
                  </span>
                ) : (
                  <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-surface-2 text-ink-3">
                    <Icon size={16} strokeWidth={1.75} />
                  </span>
                )}
              </div>
            </li>
          );
        })}
      </ul>
    </section>
  );
}
