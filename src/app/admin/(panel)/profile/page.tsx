"use client";

import { useState } from "react";
import { PageHeader } from "@/components/admin/PageHeader";
import { Button } from "@/components/ui/Button";
import { Avatar } from "@/components/ui/Avatar";
import { Field, inputClass } from "@/components/admin/form";

export default function AdminProfilePage() {
  const [current, setCurrent] = useState("");
  const [next, setNext] = useState("");
  const [confirm, setConfirm] = useState("");
  const [message, setMessage] = useState<{ text: string; ok: boolean } | null>(null);

  function onChangePassword(e: React.FormEvent) {
    e.preventDefault();
    if (next.length < 8) {
      setMessage({ text: "New password must be at least 8 characters", ok: false });
      return;
    }
    if (next !== confirm) {
      setMessage({ text: "New passwords do not match", ok: false });
      return;
    }
    if (!current) {
      setMessage({ text: "Enter your current password", ok: false });
      return;
    }
    setMessage({ text: "Password updated", ok: true });
    setCurrent("");
    setNext("");
    setConfirm("");
  }

  return (
    <>
      <PageHeader title="Profile" description="Your admin account" />

      <section className="rounded-rmd border border-line bg-surface p-5">
        <div className="flex items-center gap-4">
          <Avatar alt="Shristy Admin" size={64} />
          <div>
            <p className="text-title font-bold text-ink">Shristy Admin</p>
            <p className="text-label text-ink-2">admin@getnayi.com</p>
            <span className="mt-1.5 inline-block rounded-full bg-accent-soft px-2.5 py-1 text-micro font-medium text-accent">Super Admin</span>
          </div>
        </div>
        <div className="grid gap-4 pt-6 sm:grid-cols-2">
          <Field label="Display name">
            <input type="text" defaultValue="Shristy Admin" className={inputClass} />
          </Field>
          <Field label="Email">
            <input type="email" defaultValue="admin@getnayi.com" className={inputClass} />
          </Field>
        </div>
        <div className="pt-4">
          <Button size="sm">Save profile</Button>
        </div>
      </section>

      <section className="mt-4 rounded-rmd border border-line bg-surface p-5">
        <h2 className="pb-4 text-body font-semibold text-ink">Change password</h2>
        <form onSubmit={onChangePassword} className="flex max-w-sm flex-col gap-4" noValidate>
          <Field label="Current password">
            <input type="password" value={current} onChange={(e) => setCurrent(e.target.value)} className={inputClass} autoComplete="current-password" />
          </Field>
          <Field label="New password">
            <input type="password" value={next} onChange={(e) => setNext(e.target.value)} className={inputClass} autoComplete="new-password" />
          </Field>
          <Field label="Confirm new password">
            <input type="password" value={confirm} onChange={(e) => setConfirm(e.target.value)} className={inputClass} autoComplete="new-password" />
          </Field>
          {message && (
            <p className={message.ok ? "text-label text-emerald-400" : "text-label text-like"}>{message.text}</p>
          )}
          <div>
            <Button type="submit" size="sm">Update password</Button>
          </div>
        </form>
      </section>
    </>
  );
}
