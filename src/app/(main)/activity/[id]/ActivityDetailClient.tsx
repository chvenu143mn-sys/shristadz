"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { useBack } from "@/hooks/useBack";
import {
  ArrowUpRight,
  Bell,
  CheckCheck,
  ChevronLeft,
  Heart,
  MessageCircle,
  MessageSquareQuote,
  Play,
  Scale,
  UserPlus,
} from "lucide-react";
import { Avatar } from "@/lib/ui/Avatar";
import { timeAgo } from "@/utils/format";
import { notificationActionLabel, type NotificationDetail } from "../notification";
import "@/features/operate/operate.css";

const KIND_ICON = {
  like: { Icon: Heart, tone: "like", fill: true },
  comment: { Icon: MessageCircle, tone: "comment", fill: false },
  follow: { Icon: UserPlus, tone: "follow", fill: false },
  mention: { Icon: MessageSquareQuote, tone: "mention", fill: false },
  legal: { Icon: Scale, tone: "legal", fill: false },
  system: { Icon: Bell, tone: "system", fill: false },
} as const;

const KIND_LABEL: Record<NotificationDetail["kind"], string> = {
  like: "Like",
  comment: "Comment",
  follow: "New follower",
  mention: "Mention",
  legal: "Policy update",
  system: "Update",
};

function absoluteTime(iso: string) {
  if (!iso) return "";
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return "";
  return new Intl.DateTimeFormat("en-IN", {
    dateStyle: "medium",
    timeStyle: "short",
  }).format(date);
}

export function ActivityDetailClient({ detail }: { detail: NotificationDetail }) {
  const goBack = useBack("/activity");
  const exactTime = absoluteTime(detail.createdAt);
  const [readState, setReadState] = useState<"read" | "pending" | "error">(
    detail.isRead ? "read" : "pending"
  );

  useEffect(() => {
    if (detail.isRead) return;
    let alive = true;
    fetch("/api/notifications", {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ notificationIds: [detail.id] }),
    })
      .then((res) => {
        if (!alive) return;
        if (!res.ok) {
          setReadState("error");
          return;
        }
        setReadState("read");
        window.dispatchEvent(new Event("gn:notifications-read"));
      })
      .catch(() => {
        if (alive) setReadState("error");
      });
    return () => {
      alive = false;
    };
  }, [detail.id, detail.isRead]);

  const { Icon, tone, fill } = KIND_ICON[detail.kind] ?? KIND_ICON.system;
  const actorName = detail.actor?.name || detail.actor?.username || "Someone";
  const actorHref = detail.actor?.username
    ? `/u/${detail.actor.username}`
    : detail.actor?.id
      ? `/creator/${detail.actor.id}`
      : null;
  const actionLabel = notificationActionLabel(detail.type, detail.kind);
  const videoHref = detail.video ? `/video/${detail.video.id}` : null;
  const showCta = !!detail.href && detail.href !== actorHref && detail.href !== videoHref;

  return (
    <div className="ac-root ad-root">
      <header className="ac-topbar">
        <button type="button" onClick={goBack} className="op-backbtn" aria-label="Back">
          <ChevronLeft size={22} strokeWidth={2} />
        </button>
        <h1 className="ac-topbar-title">Activity</h1>
        <Link href="/activity" className="ac-markread">
          All activity
        </Link>
      </header>

      <main className="ad-main">
        <article className="ad-card">
          <div className="ad-head">
            <span className={`ad-kind ad-kind--${tone}`} aria-hidden>
              <Icon size={20} strokeWidth={2} fill={fill && detail.kind === "like" ? "currentColor" : "none"} />
            </span>
            <div className="ad-head-copy">
              <span className="ad-kicker">{KIND_LABEL[detail.kind] ?? "Update"}</span>
              <h2 className="ad-title">{detail.title || "Activity"}</h2>
              <span className="ad-time">
                <time dateTime={detail.createdAt}>{timeAgo(detail.createdAt)}</time>
                {exactTime ? ` · ${exactTime}` : ""}
              </span>
            </div>
          </div>

          {detail.body && <p className="ad-body">{detail.body}</p>}

          {detail.actor && actorHref && (
            <Link href={actorHref} className="ad-linkrow">
              {detail.actor.image ? (
                <Avatar src={detail.actor.image} alt="" size={44} />
              ) : (
                <span className="ad-avatar-fallback" aria-hidden>
                  {actorName.charAt(0).toUpperCase()}
                </span>
              )}
              <span className="ad-linkcopy">
                <span className="ad-linktitle">{actorName}</span>
                {detail.actor.username && <span className="ad-linksub">@{detail.actor.username}</span>}
              </span>
              <ArrowUpRight size={16} strokeWidth={2} aria-hidden />
            </Link>
          )}

          {detail.video && (
            <Link href={`/video/${detail.video.id}`} className="ad-linkrow ad-linkrow--video">
              {detail.video.thumbnailUrl ? (
                // eslint-disable-next-line @next/next/no-img-element
                <img src={detail.video.thumbnailUrl} alt="" className="ad-video-thumb" loading="lazy" />
              ) : (
                <span className="ad-video-thumb ad-video-thumb--fallback" aria-hidden>
                  <Play size={16} strokeWidth={2} />
                </span>
              )}
              <span className="ad-linkcopy">
                <span className="ad-linksub">Video</span>
                <span className="ad-linktitle">{detail.video.title || "Watch the video"}</span>
              </span>
              <ArrowUpRight size={16} strokeWidth={2} aria-hidden />
            </Link>
          )}

          {showCta && detail.href && (
            <Link href={detail.href} className="ad-cta">
              {actionLabel}
              <ArrowUpRight size={16} strokeWidth={2.2} aria-hidden />
            </Link>
          )}

          {readState === "read" && (
            <div className="ad-status">
              <CheckCheck size={14} strokeWidth={2} aria-hidden />
              Marked as read
            </div>
          )}
          {readState === "error" && (
            <div className="ad-status ad-status--error">
              Couldn&apos;t mark this as read. It will stay unread until you try again.
            </div>
          )}
        </article>
      </main>
    </div>
  );
}
