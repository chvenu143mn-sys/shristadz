"use client";

import { useState } from "react";
import { Heart, MessageCircle, UserPlus, MessageSquareQuote, Bell, ChevronRight, Scale } from "lucide-react";
import { useRouter } from "next/navigation";
import { Avatar } from "@/components/ui/Avatar";
import { cn } from "@/utils/cn";

export type NotificationKind = "like" | "comment" | "follow" | "mention" | "legal" | "system";

export type NotificationItem = {
  id: string;
  kind: NotificationKind;
  title: string;
  body?: string;
  time: string;
  isRead: boolean;
  href?: string;
};

const iconFor = {
  like: { Icon: Heart, className: "text-like" },
  comment: { Icon: MessageCircle, className: "text-ink" },
  follow: { Icon: UserPlus, className: "text-ink" },
  mention: { Icon: MessageSquareQuote, className: "text-ink" },
  legal: { Icon: Scale, className: "text-accent" },
  system: { Icon: Bell, className: "text-ink" },
} as const;

export function ActivityClient({ notifications }: { notifications: NotificationItem[] }) {
  const router = useRouter();

  const newEvents = notifications.filter((n) => !n.isRead);
  const earlierEvents = notifications.filter((n) => n.isRead);

  return (
    <main className="min-h-[100dvh] pb-[calc(76px+env(safe-area-inset-bottom))]">
      <header
        className="sticky top-0 z-header border-b border-line bg-bg"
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
          className="group flex w-full items-center justify-between gap-4 rounded-rmd border border-line bg-surface p-4 transition-colors duration-state ease-calm hover:bg-surface"
        >
          <div className="flex items-center gap-4">
            <span className="flex h-10 w-10 items-center justify-center rounded-full bg-surface-2 text-ink">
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

      {notifications.length === 0 ? (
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
  const router = useRouter();
  if (items.length === 0) return null;

  return (
    <section className="mt-5">
      <h2
        className={cn(
          "px-4 text-body font-bold",
          accent ? "text-ink" : "text-ink-3"
        )}
      >
        {title}
      </h2>
      <ul className="mt-1 divide-y divide-line">
        {items.map((e) => {
          const { Icon, className } = iconFor[e.kind];
          const unread = accent;
          const handleClick = e.href ? () => router.push(e.href!) : undefined;
          return (
            <li key={e.id}>
              <div
                role={handleClick ? "button" : undefined}
                tabIndex={handleClick ? 0 : undefined}
                onClick={handleClick}
                onKeyDown={handleClick ? (ev) => { if (ev.key === "Enter" || ev.key === " ") { ev.preventDefault(); handleClick(); } } : undefined}
                className={cn(
                  "flex w-full items-center gap-3 px-4 py-3.5 text-left",
                  handleClick && "cursor-pointer transition-colors duration-state ease-calm hover:bg-surface-2 active:bg-surface-2",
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
                      strokeWidth={2}
                      fill={e.kind === "like" ? "currentColor" : "none"}
                    />
                  </span>
                  {unread && (
                     <span className="absolute -right-0.5 -top-0.5 h-2 w-2 rounded-full bg-ink" />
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
                  <span className="shrink-0 rounded-full bg-ink px-4 py-1.5 text-label font-medium text-bg">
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
