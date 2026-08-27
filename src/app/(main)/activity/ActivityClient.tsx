"use client";

import { Heart, MessageCircle, UserPlus, MessageSquareQuote, Bell, ChevronRight, Scale } from "lucide-react";
import { useRouter } from "next/navigation";
import { Avatar } from "@/components/ui/Avatar";
import "@/features/operate/operate.css";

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
  like: { Icon: Heart, className: "op-like" },
  comment: { Icon: MessageCircle, className: "" },
  follow: { Icon: UserPlus, className: "" },
  mention: { Icon: MessageSquareQuote, className: "" },
  legal: { Icon: Scale, className: "" },
  system: { Icon: Bell, className: "" },
} as const;

export function ActivityClient({ notifications }: { notifications: NotificationItem[] }) {
  const router = useRouter();
  const newEvents = notifications.filter((n) => !n.isRead);
  const earlierEvents = notifications.filter((n) => n.isRead);

  return (
    <div className="op-root">
      <header className="op-topbar">
        <div className="op-topbar-left">
          <h1 className="op-topbar-title">Activity</h1>
        </div>
      </header>

      <div style={{ padding: "16px 16px 0" }}>
        <button
          type="button"
          onClick={() => router.push("/settings")}
          className="op-row-alerts-cta"
        >
          <span className="op-row-alerts-left">
            <span className="op-icon-circle" aria-hidden>
              <Bell size={20} strokeWidth={1.75} fill="currentColor" />
            </span>
            <span style={{ textAlign: "left" }}>
              <span className="op-cta-title">Customize Alerts</span>
              <span className="op-cta-sub">Manage your notification preferences</span>
            </span>
          </span>
          <ChevronRight size={18} strokeWidth={1.75} className="op-chevron" />
        </button>
      </div>

      {notifications.length === 0 ? (
        <div className="op-empty">
          <div className="op-empty-icon">
            <Bell size={24} strokeWidth={1.75} />
          </div>
          <p className="op-empty-title">No activity yet</p>
          <p className="op-empty-sub">Likes, comments, and follows will show up here.</p>
        </div>
      ) : (
        <>
          <NotificationSection title="New for You" accent events={newEvents} />
          <NotificationSection title="Earlier" events={earlierEvents} />
          <div className="op-footnote">That&rsquo;s everything from the last 7 days</div>
        </>
      )}
    </div>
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
    <section className="op-section">
      <h2 className={accent ? "op-section-head" : "op-section-head op-section-head--muted"}>{title}</h2>
      <div className="op-section-list">
        {items.map((e) => {
          const { Icon, className } = iconFor[e.kind];
          const unread = accent;
          const handleClick = e.href ? () => router.push(e.href!) : undefined;
          return (
            <div key={e.id}>
              <div
                role={handleClick ? "button" : undefined}
                tabIndex={handleClick ? 0 : undefined}
                onClick={handleClick}
                onKeyDown={
                  handleClick
                    ? (ev) => {
                        if (ev.key === "Enter" || ev.key === " ") {
                          ev.preventDefault();
                          handleClick();
                        }
                      }
                    : undefined
                }
                className={`op-notif-row ${handleClick ? "op-notif-row--clickable" : ""} ${!unread ? "op-notif-row--dim" : ""}`}
              >
                <div className="op-notif-avatar">
                  <Avatar src="" alt="" size={44} />
                  <span className={`op-notif-badge ${className}`}>
                    <Icon size={12} strokeWidth={2} fill={e.kind === "like" ? "currentColor" : "none"} />
                  </span>
                  {unread && <span className="op-notif-dot" aria-hidden />}
                </div>

                <div className="op-notif-body">
                  <span className="op-notif-title">{e.title}</span>
                  {e.body && <span className="op-notif-text">{e.body}</span>}
                  <span className="op-notif-time">{e.time}</span>
                </div>

                {e.kind === "follow" && unread ? (
                  <span className="op-notif-action">
                    <span className="op-btn-followback">Follow Back</span>
                  </span>
                ) : (
                  <span className="op-notif-action">
                    <span className="op-notif-icon">
                      <Icon size={16} strokeWidth={1.75} />
                    </span>
                  </span>
                )}
              </div>
            </div>
          );
        })}
      </div>
    </section>
  );
}
