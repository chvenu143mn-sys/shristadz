"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { useContext, useEffect, useState } from "react";
import { Bell } from "lucide-react";
import { UnreadCountContext } from "@/providers/unread-count-provider";
import "@/features/ui/ui.css";

type Note = { id?: string; title?: string; body?: string; isRead?: boolean };

/** Native-popover notification preview; the full list stays on /activity. */
export function NotificationBell() {
  const pathname = usePathname() ?? "/";
  const hidden = /^\/(login|signup|forgot-password|reset-password|auth)\b/.test(pathname);
  const unread = useContext(UnreadCountContext)?.count ?? 0;
  const [notes, setNotes] = useState<Note[]>([]);
  const [loaded, setLoaded] = useState(false);

  useEffect(() => {
    if (loaded) return;
    let active = true;
    fetch("/api/notifications?limit=5&enriched=1", { credentials: "include" })
      .then((r) => (r.ok ? r.json() : null))
      .then((json: { notifications?: Note[] } | null) => {
        if (!active) return;
        setNotes(Array.isArray(json?.notifications) ? json.notifications : []);
        setLoaded(true);
      })
      .catch(() => setLoaded(true));
    return () => {
      active = false;
    };
  }, [loaded]);

  if (hidden) return null;

  return (
    <div className="nt-bell">
      <button
        type="button"
        className="nt-bell-btn"
        popoverTarget="nt-bell-panel"
        aria-label={unread > 0 ? `Notifications, ${unread} unread` : "Notifications"}
      >
        <Bell size={20} strokeWidth={1.75} aria-hidden />
        {unread > 0 && <span className="nt-bell-badge">{unread > 9 ? "9+" : unread}</span>}
      </button>
      <div id="nt-bell-panel" className="nt-bell-panel" popover="auto">
        <div className="nt-bell-head">Notifications</div>
        {notes.length === 0 ? (
          <p className="nt-bell-empty">Nothing new yet.</p>
        ) : (
          <ul className="nt-bell-list">
            {notes.map((note, i) => (
              <li key={note.id ?? i} className="nt-bell-item">
                <strong>{note.title ?? "Notification"}</strong>
                {note.body ? <span>{note.body}</span> : null}
              </li>
            ))}
          </ul>
        )}
        <Link href="/activity" className="nt-bell-all" popoverTarget="nt-bell-panel" popoverTargetAction="hide">
          See all notifications
        </Link>
      </div>
    </div>
  );
}
