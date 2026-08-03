"use client";

import { useCallback, useEffect, useState } from "react";
import { PageHeader } from "@/components/admin/PageHeader";
import { Button } from "@/components/ui/Button";
import { Field, inputClass, textareaClass } from "@/components/admin/form";
import { Send } from "lucide-react";

type NotificationRow = {
  id: string;
  title: string;
  body: string;
  segment: string;
  sent: string;
  opens: number;
};

export default function NotificationsPage() {
  const [notifications, setNotifications] = useState<NotificationRow[]>([]);
  const [loading, setLoading] = useState(true);
  const [title, setTitle] = useState("");
  const [body, setBody] = useState("");
  const [sending, setSending] = useState(false);
  const [sent, setSent] = useState(false);

  const load = useCallback(async () => {
    try {
      const res = await fetch("/api/notifications");
      if (res.ok) {
        const data = await res.json();
        setNotifications(data.notifications ?? []);
      }
    } catch (err) {
      console.error(err);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    load();
  }, [load]);

  async function send() {
    if (!title.trim()) return;
    setSending(true);
    try {
      const res = await fetch("/api/notifications", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ title, body }),
      });
      if (res.ok) {
        setSent(true);
        setTitle("");
        setBody("");
        load();
        setTimeout(() => setSent(false), 4000);
      }
    } catch (err) {
      console.error(err);
    } finally {
      setSending(false);
    }
  }

  return (
    <>
      <PageHeader title="Notifications" description="Send broadcast notifications to users" />

      <section className="rounded-rmd border border-line bg-surface p-5">
        <h2 className="pb-4 text-body font-semibold text-ink">Compose broadcast</h2>
        <div className="flex flex-col gap-4">
          <Field label="Title">
            <input type="text" value={title} onChange={(e) => setTitle(e.target.value)} placeholder="e.g. Weekend sale is live" className={inputClass} />
          </Field>
          <Field label="Body">
            <textarea rows={3} value={body} onChange={(e) => setBody(e.target.value)} placeholder="Notification message" className={textareaClass} />
          </Field>
          <div className="flex items-center gap-3">
            <Button onClick={send} disabled={sending || !title.trim()}>
              <Send size={15} /> {sending ? "Sending…" : "Send notification"}
            </Button>
            {sent && <span className="text-label text-emerald-400">Sent to all users</span>}
          </div>
        </div>
      </section>

      <section className="mt-4 rounded-rmd border border-line bg-surface p-5">
        <h2 className="pb-3 text-body font-semibold text-ink">Sent notifications</h2>
        {loading ? (
          <p className="py-8 text-center text-micro text-ink-3">Loading…</p>
        ) : notifications.length === 0 ? (
          <p className="py-8 text-center text-micro text-ink-3">No notifications sent yet</p>
        ) : (
          <ul className="flex flex-col">
            {notifications.map((n) => (
              <li key={n.id} className="flex flex-wrap items-center gap-3 border-b border-line py-3 last:border-0">
                <div className="min-w-0 flex-1">
                  <p className="font-medium text-ink">{n.title}</p>
                  <p className="truncate text-label text-ink-2">{n.body}</p>
                </div>
                <span className="rounded-full bg-white/8 px-2.5 py-1 text-micro text-ink-2">{n.segment}</span>
                <span className="text-micro text-ink-3">{n.sent}</span>
                <span className="text-micro font-medium text-ink-2">{n.opens} opens</span>
              </li>
            ))}
          </ul>
        )}
      </section>
    </>
  );
}
