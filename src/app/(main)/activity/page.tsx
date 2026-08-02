"use client";

import { Heart, MessageCircle, UserPlus, AtSign, Bell, ChevronRight } from "lucide-react";
import { useRouter } from "next/navigation";
import { feed } from "@/features/feed";
import { Avatar } from "@/components/ui/Avatar";
import { VerifiedBadge } from "@/components/ui/Badge";
import { cn } from "@/utils/cn";

type Event = {
  id: string;
  kind: "like" | "comment" | "follow" | "mention";
  actor: { name: string; handle: string; avatarUrl: string; verified?: boolean };
  detail: string;
  snippet?: string;
  thumb: string;
  time: string;
  videoId: string;
};

const events: Event[] = [
  {
    id: "e1",
    kind: "like",
    actor: { name: "Devin", handle: "devink", avatarUrl: `https://images.unsplash.com/photo-1535713875002-d1a0e087f835?auto=format&fit=crop&w=100&h=100&q=80` },
    detail: "liked your video on Pixel Buds Pro 2",
    thumb: feed[0].posterUrl,
    time: "12m",
    videoId: feed[0].id,
  },
  {
    id: "e2",
    kind: "comment",
    actor: { name: "Sam", handle: "sam.or", avatarUrl: `https://images.unsplash.com/photo-1607746882042-9446354fe90a?auto=format&fit=crop&w=100&h=100&q=80` },
    detail: "commented on your video",
    snippet: "Ordered. The fit with the small tips is night and day.",
    thumb: feed[0].posterUrl,
    time: "34m",
    videoId: feed[0].id,
  },
  {
    id: "e3",
    kind: "follow",
    actor: { name: "Leo Tanaka", handle: "leo.gear", avatarUrl: `https://images.unsplash.com/photo-1500648767791-00dcc994a43e?auto=format&fit=crop&w=100&h=100&q=80`, verified: true },
    detail: "started following you",
    thumb: feed[1].posterUrl,
    time: "1h",
    videoId: feed[1].id,
  },
  {
    id: "e4",
    kind: "mention",
    actor: { name: "Priya Rao", handle: "pri.kitchen", avatarUrl: `https://images.unsplash.com/photo-1438761681033-6461ffad8d80?auto=format&fit=crop&w=100&h=100&q=80` },
    detail: "mentioned you in a comment",
    snippet: "@mayabuilds your knife test convinced me, ordering the Misen.",
    thumb: feed[2].posterUrl,
    time: "3h",
    videoId: feed[2].id,
  },
  {
    id: "e5",
    kind: "like",
    actor: { name: "Jules Martin", handle: "juleswears", avatarUrl: `https://images.unsplash.com/photo-1492562080023-ab3db95bfbce?auto=format&fit=crop&w=100&h=100&q=80`, verified: true },
    detail: "liked your video on the One-Piece Laptop Stand",
    thumb: feed[4].posterUrl,
    time: "6h",
    videoId: feed[4].id,
  },
  {
    id: "e6",
    kind: "comment",
    actor: { name: "Noah", handle: "noahcooks", avatarUrl: `https://images.unsplash.com/photo-1507003211169-0a1dd7228f2d?auto=format&fit=crop&w=100&h=100&q=80` },
    detail: "commented on your video",
    snippet: "Edge retention after a month?",
    thumb: feed[2].posterUrl,
    time: "1d",
    videoId: feed[2].id,
  },
];

const iconFor = {
  like: { Icon: Heart, className: "text-like" },
  comment: { Icon: MessageCircle, className: "text-ink" },
  follow: { Icon: UserPlus, className: "text-ink" },
  mention: { Icon: AtSign, className: "text-ink" },
} as const;

const newEvents = events.slice(0, 3);
const earlierEvents = events.slice(3);

export default function ActivityPage() {
  const router = useRouter();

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

      <NotificationSection title="New for You" accent events={newEvents} />
      <NotificationSection title="Earlier" events={earlierEvents} />

      <div className="px-4 py-8 text-center">
        <p className="text-micro text-ink-3">That&rsquo;s everything from the last 7 days</p>
      </div>
    </main>
  );
}

function NotificationSection({
  title,
  events: items,
  accent = false,
}: {
  title: string;
  events: Event[];
  accent?: boolean;
}) {
  const router = useRouter();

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
              <button
                type="button"
                onClick={() => router.push(`/feed?v=${e.videoId}`)}
                className={cn(
                  "flex w-full items-center gap-3 px-4 py-3.5 text-left transition-colors duration-state ease-calm hover:bg-white/5 active:bg-white/8",
                  !unread && "opacity-60 grayscale-[0.3]"
                )}
              >
                <div className="relative shrink-0">
                  <Avatar src={e.actor.avatarUrl} alt={e.actor.name} size={44} />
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
                    <span className="font-semibold text-ink">{e.actor.name}</span>
                    {e.actor.verified && (
                      <span className="ml-1 inline-flex translate-y-0.5">
                        <VerifiedBadge size={12} />
                      </span>
                    )}{" "}
                    <span className="text-ink-2">{e.detail}</span>
                  </p>
                  {e.snippet && (
                    <p className="mt-0.5 truncate text-caption text-ink-3">
                      &ldquo;{e.snippet}&rdquo;
                    </p>
                  )}
                  <span className="text-micro text-ink-3">{e.time}</span>
                </div>

                {e.kind === "follow" && unread ? (
                  <span className="shrink-0 rounded-full bg-accent px-4 py-1.5 text-label font-medium text-white transition-transform duration-state ease-calm active:scale-95">
                    Follow Back
                  </span>
                ) : (
                  <div className="h-12 w-12 shrink-0 overflow-hidden rounded-rsm bg-surface-2">
                    {/* eslint-disable-next-line @next/next/no-img-element */}
                    <img src={e.thumb} alt="" className="h-full w-full object-cover" />
                  </div>
                )}
              </button>
            </li>
          );
        })}
      </ul>
    </section>
  );
}
