"use client";

import { SkeletonRows } from "@/components/admin/Skeleton";
import { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import { PageHeader } from "@/components/admin/PageHeader";
import { Button } from "@/lib/ui/Button";
import { Field, inputClass, textareaClass } from "@/components/admin/form";
import { DataTable, type Column } from "@/components/admin/DataTable";
import { StatCard } from "@/components/admin/StatCard";
import { Send } from "lucide-react";
import { adminMutate, mutationMessage } from "@/lib/admin-fetch";
import { reportAdminError } from "@/lib/admin-telemetry";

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
  { value: "test", label: "Test (single user)" },
  { value: "all", label: "All users (whole table)" },
] as const;

const BROADCAST_CONFIRM_PHRASE = "SEND TO ALL";

export default function NotificationsPage() {
  const [notifications, setNotifications] = useState<BroadcastRow[]>([]);
  const [loading, setLoading] = useState(true);
  const [title, setTitle] = useState("");
  const [body, setBody] = useState("");
  const [destination, setDestination] = useState("");
  // Default to a single test recipient. "All users" is now an explicit,
  // typed-confirmation choice rather than the path of least resistance.
  const [audience, setAudience] = useState<(typeof AUDIENCE_OPTIONS)[number]["value"]>("test");
  const [testUserId, setTestUserId] = useState("");
  const [confirmText, setConfirmText] = useState("");
  const [recipientCount, setRecipientCount] = useState<number | null>(null);
  const [countError, setCountError] = useState(false);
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
        reportAdminError(err, "notifications");
        setLoadError(true);
      })
      .finally(() => setLoading(false));
  }, []);

  useEffect(() => {
    load();
  }, [load]);

  function changeAudience(value: (typeof AUDIENCE_OPTIONS)[number]["value"]) {
    setAudience(value);
    setRecipientCount(null);
    setCountError(false);
    setConfirmText("");
  }

  // Show the real recipient count before the send button unlocks.
  useEffect(() => {
    if (audience !== "all") return;
    let cancelled = false;
    fetch("/api/notifications/audience", { cache: "no-store" })
      .then(async (res) => {
        if (!res.ok) throw new Error("Failed to count recipients");
        const data = await res.json();
        if (!cancelled) setRecipientCount(typeof data?.recipients === "number" ? data.recipients : null);
      })
      .catch(() => {
        if (!cancelled) setCountError(true);
      });
    return () => {
      cancelled = true;
    };
  }, [audience]);

  const allUsersConfirmed = audience !== "all" || confirmText.trim() === BROADCAST_CONFIRM_PHRASE;

  async function send() {
    if (!title.trim() || !allUsersConfirmed) return;
    setSending(true);
    setError(null);
    try {
      const payload: Record<string, unknown> = { title, body, destination, audience };
      if (audience === "test") payload.testUserId = testUserId.trim();
      if (audience === "all") payload.confirm = confirmText.trim();
      const data = await adminMutate<{ sent?: number }>("/api/notifications", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(payload),
      });
      setSent(true);
      setTitle("");
      setBody("");
      setDestination("");
      setConfirmText("");
      load();
      setTimeout(() => setSent(false), 4000);
      if (typeof data?.sent === "number" && data.sent === 0) {
        setError("No recipients matched this audience.");
      }
    } catch (err) {
      setError(mutationMessage(err, "Failed to send."));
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
                onChange={(e) => changeAudience(e.target.value as typeof audience)}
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
            {audience === "all" && (
              <Field
                label={`Type ${BROADCAST_CONFIRM_PHRASE} to confirm`}
                hint={
                  countError
                    ? "Couldn't count recipients - retry before sending"
                    : recipientCount === null
                      ? "Counting recipients…"
                      : `This notifies ${recipientCount.toLocaleString("en-IN")} accounts`
                }
              >
                <input
                  type="text"
                  value={confirmText}
                  onChange={(e) => setConfirmText(e.target.value)}
                  placeholder={BROADCAST_CONFIRM_PHRASE}
                  autoComplete="off"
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
            <Button
              onClick={send}
              disabled={
                sending ||
                !title.trim() ||
                !allUsersConfirmed ||
                (audience === "all" && recipientCount === null)
              }
            >
              <Send size={15} /> {sending ? "Sending…" : "Send notification"}
            </Button>
            {sent && <span className="text-label text-success">Sent</span>}
            {!allUsersConfirmed && (
              <span className="text-label text-ink-3">
                Type {BROADCAST_CONFIRM_PHRASE} to enable sending to everyone.
              </span>
            )}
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
            <StatCard label="Total recipients (all-time)" value={String(notifications.reduce((s, n) => s + n.audience, 0))} />
            <StatCard label="Push opened" value={String(notifications.reduce((s, n) => s + n.pushOpened, 0))} />
            <StatCard label="Push clicked" value={String(notifications.reduce((s, n) => s + n.pushClicked, 0))} />
          </div>
        )}
        {loading ? (
          <SkeletonRows label="Loading notifications…" compact />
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
