"use client";

import { useState } from "react";
import { PageHeader } from "@/components/admin/PageHeader";
import { Button } from "@/components/ui/Button";
import { Field, inputClass, textareaClass, selectClass } from "@/components/admin/form";
import { notifications } from "@/lib/mock/admin";
import { Send } from "lucide-react";

export default function NotificationsPage() {
  const [sent, setSent] = useState(false);

  return (
    <>
      <PageHeader title="Notifications" description="Send broadcast notifications to users" />

      <section className="rounded-rmd border border-line bg-surface p-5">
        <h2 className="pb-4 text-body font-semibold text-ink">Compose broadcast</h2>
        <div className="flex flex-col gap-4">
          <Field label="Title">
            <input type="text" placeholder="e.g. Weekend sale is live" className={inputClass} />
          </Field>
          <Field label="Body">
            <textarea rows={3} placeholder="Notification message" className={textareaClass} />
          </Field>
          <div className="grid gap-4 sm:grid-cols-2">
            <Field label="Target segment">
              <select className={selectClass} defaultValue="All users">
                <option>All users</option>
                <option>Creators</option>
                <option>Brands</option>
                <option>Inactive 7+ days</option>
              </select>
            </Field>
            <Field label="Schedule" hint="Leave empty to send immediately">
              <input type="datetime-local" className={inputClass} />
            </Field>
          </div>
          <div className="flex items-center gap-3">
            <Button onClick={() => setSent(true)}>
              <Send size={15} /> Send notification
            </Button>
            {sent && <span className="text-label text-emerald-400">Queued for delivery</span>}
          </div>
        </div>
      </section>

      <section className="mt-4 rounded-rmd border border-line bg-surface p-5">
        <h2 className="pb-3 text-body font-semibold text-ink">Sent notifications</h2>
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
      </section>
    </>
  );
}
