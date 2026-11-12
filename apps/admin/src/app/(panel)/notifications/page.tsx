"use client";

import { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import { PageHeader } from "@/components/admin/PageHeader";
import { Button } from "@/lib/ui/Button";
import { Field, inputClass, textareaClass } from "@/components/admin/form";
import { DataTable, type Column } from "@/components/admin/DataTable";
import { StatCard } from "@/components/admin/StatCard";
import { Send } from "lucide-react";

type BroadcastRow = {
  id: string;
  title: string;
  sent: string;
  audience: number;
  pushSent: number;
  pushOpened: number;
  pushClicked: number;
  inAppRead: number;
};

const AUDIENCE_OPTIONS = [
  { value: "all", label: "All users" },
  { value: "test", label: "Test (single user)" },
] as const;

export default function NotificationsPage() {
  const [notifications, setNotifications] = useState<BroadcastRow[]>([]);
  const [loading, setLoading] = useState(true);
  const [title, setTitle] = useState("");
  const [body, setBody] = useState("");
  const [destination, setDestination] = useState("");
  const [audience, setAudience] = useState<(typeof AUDIENCE_OPTIONS)[number]["value"]>("all");
  const [testUserId, setTestUserId] = useState("");
  const [sending, setSending] = useState(false);
  const [sent, setSent] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [loadError, setLoadError] = useState(false);

  const load = useCallback(() => {
    fetch("/api/notifications", { cache: "no-store" })
      .then(async (res) => {
        if (!res.ok) throw new Error("Failed to fetch broadcasts");
        const data = await res.json();
        setNotifications(data.notifications ?? []);
        setLoadError(false);
      })
      .catch((err) => {
        console.error(err);
        setLoadError(true);
      })
      .finally(() => setLoading(false));
  }, []);

  useEffect(() => {
    load();
  }, [load]);

  async function send() {
    if (!title.trim()) return;
    setSending(true);
    setError(null);
    try {
      const payload: Record<string, unknown> = { title, body, destination, audience };
      if (audience === "test") payload.testUserId = testUserId.trim();
      const res = await fetch("/api/notifications", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(payload),
      });
      const data = await res.json().catch(() => ({}));
      if (res.ok) {
        setSent(true);
        setTitle("");
        setBody("");
        setDestination("");
        load();
        setTimeout(() => setSent(false), 4000);
      } else {
        setError(data?.error ?? "Failed to send");
      }
    } catch (err) {
      setError("Failed to send. Try again.");
    } finally {
      setSending(false);
    }
  }

  const columns: Column<BroadcastRow>[] = [
    {
      key: "title",
      header: "Title",
      width: 220,
      render: (r) => <span className="font-medium text-ink">{r.title}</span>,
    },
    {
      key: "sent",
      header: "Sent",
      width: 120,
      render: (r) => <span className="text-ink-3">{r.sent}</span>,
    },
    {
      key: "audience",
      header: "Audience",
      width: 90,
      render: (r) => <span className="text-ink-2">{r.audience}</span>,
    },
    {
      key: "pushSent",
      header: "Push sent",
      width: 90,
      render: (r) => <span className="text-ink-2">{r.pushSent}</span>,
    },
    {
      key: "pushOpened",
      header: "Push opened",
      width: 100,
      render: (r) => <span className="text-ink-2">{r.pushOpened}</span>,
    },
    {
      key: "pushClicked",
      header: "Push clicked",
      width: 100,
      render: (r) => <span className="text-ink-2">{r.pushClicked}</span>,
    },
    {
      key: "inAppRead",
      header: "In-app read",
      width: 100,
      render: (r) => <span className="text-ink-2">{r.inAppRead}</span>,
    },
  ];

  return (
    <>
      <PageHeader title="Notifications" description="Compose broadcasts, send test pushes, and view real delivery/engagement stats" />

      <section className="rounded-rmd border border-line bg-surface p-5">
        <h2 className="pb-4 text-body font-semibold text-ink">Compose broadcast</h2>
        <div className="flex flex-col gap-4">
          <div className="grid gap-4 md:grid-cols-2">
            <Field label="Audience">
              <select
                value={audience}
                onChange={(e) => setAudience(e.target.value as typeof audience)}
                className={inputClass}
              >
                {AUDIENCE_OPTIONS.map((o) => (
                  <option key={o.value} value={o.value}>
                    {o.label}
                  </option>
                ))}
              </select>
            </Field>
            {audience === "test" && (
              <Field label="Test user ID (blank = send to you)">
                <input
                  type="text"
                  value={testUserId}
                  onChange={(e) => setTestUserId(e.target.value)}
                  placeholder="blank = your own account"
                  className={inputClass}
                />
              </Field>
            )}
          </div>
          <Field label="Title">
            <input type="text" value={title} onChange={(e) => setTitle(e.target.value)} placeholder="e.g. Weekend sale is live" className={inputClass} />
          </Field>
          <Field label="Body">
            <textarea rows={3} value={body} onChange={(e) => setBody(e.target.value)} placeholder="Notification message" className={textareaClass} />
          </Field>
          <Field label="Destination (deep link, e.g. /video/abc123)">
            <input type="text" value={destination} onChange={(e) => setDestination(e.target.value)} placeholder="/activity" className={inputClass} />
          </Field>
          <div className="flex items-center gap-3">
            <Button onClick={send} disabled={sending || !title.trim()}>
              <Send size={15} /> {sending ? "Sending…" : "Send notification"}
            </Button>
            {sent && <span className="text-label text-success">Sent</span>}
            {error && <span className="text-label text-error">{error}</span>}
          </div>
        </div>
      </section>

      <p className="mt-3 text-micro text-ink-3">
        For scheduled or pre-approved broadcasts, use{" "}
        <Link href="/campaigns" className="text-accent hover:underline">Campaigns</Link>.
      </p>

      <section className="mt-4 rounded-rmd border border-line bg-surface p-5">
        <h2 className="pb-3 text-body font-semibold text-ink">Broadcast history</h2>
        {notifications.length > 0 && (
          <div className="grid grid-cols-2 gap-3 pb-5 lg:grid-cols-4">
            <StatCard label="Total broadcasts" value={String(notifications.length)} />
            <StatCard label="Total audience" value={String(notifications.reduce((s, n) => s + n.audience, 0))} />
            <StatCard label="Push opened" value={String(notifications.reduce((s, n) => s + n.pushOpened, 0))} />
            <StatCard label="Push clicked" value={String(notifications.reduce((s, n) => s + n.pushClicked, 0))} />
          </div>
        )}
        {loading ? (
          <p className="py-8 text-center text-micro text-ink-3">Loading…</p>
        ) : loadError ? (
          <p className="py-8 text-center text-micro text-error">Couldn&apos;t load broadcasts  -  try refreshing the page</p>
        ) : notifications.length === 0 ? (
          <p className="py-8 text-center text-micro text-ink-3">No broadcasts yet</p>
        ) : (
          <DataTable columns={columns} rows={notifications} rowKey={(r) => r.id} empty="No broadcasts" />
        )}
      </section>
    </>
  );
}
