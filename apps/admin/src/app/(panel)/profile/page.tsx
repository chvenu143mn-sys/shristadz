"use client";

import { useCallback, useEffect, useState } from "react";
import { PageHeader } from "@/components/admin/PageHeader";
import { Button } from "@/lib/ui/Button";
import { Avatar } from "@/lib/ui/Avatar";
import { Field, inputClass } from "@/components/admin/form";
import { AdminLoadError } from "@/components/admin/AdminLoadError";
import { reportAdminError } from "@/lib/admin-telemetry";

type Me = {
  id: string;
  email: string;
  name: string | null;
  username: string;
  image: string | null;
  isVerified: boolean;
};

export default function AdminProfilePage() {
  const [me, setMe] = useState<Me | null>(null);
  const [loadError, setLoadError] = useState(false);
  const [name, setName] = useState("");
  const [current, setCurrent] = useState("");
  const [next, setNext] = useState("");
  const [confirm, setConfirm] = useState("");
  const [message, setMessage] = useState<{ text: string; ok: boolean } | null>(null);
  const [savingProfile, setSavingProfile] = useState(false);

  const loadMe = useCallback(async () => {
    setLoadError(false);
    try {
      const r = await fetch("/api/me");
      if (!r.ok) {
        setLoadError(true);
        return;
      }
      const data = await r.json();
      if (data.user) {
        setMe(data.user);
        setName(data.user.name ?? data.user.username);
      } else {
        setLoadError(true);
      }
    } catch (err) {
      reportAdminError(err, "profile");
      setLoadError(true);
    }
  }, []);

  useEffect(() => {
    const timer = setTimeout(() => void loadMe(), 0);
    return () => clearTimeout(timer);
  }, [loadMe]);

  async function saveProfile(e: React.FormEvent) {
    e.preventDefault();
    setSavingProfile(true);
    try {
      const res = await fetch("/api/me", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ name }),
      });
      setMessage({ text: res.ok ? "Profile updated" : "Failed to update profile", ok: res.ok });
    } catch {
      setMessage({ text: "Failed to update profile", ok: false });
    } finally {
      setSavingProfile(false);
    }
  }

  async function onChangePassword(e: React.FormEvent) {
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

    const res = await fetch("/api/me/change-password", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ currentPassword: current, newPassword: next }),
    });
    const data = await res.json();
    if (!res.ok) {
      setMessage({ text: data.error ?? "We couldn't update your password. Please try again.", ok: false });
      return;
    }

    setMessage({ text: "Password updated", ok: true });
    setCurrent("");
    setNext("");
    setConfirm("");
  }

  const displayName = me?.name || me?.username || "Admin";
  const email = me?.email ?? "";

  return (
    <>
      <PageHeader title="Profile" description="Your admin account" />

      {loadError ? (
        <AdminLoadError title="Couldn't load your admin profile" onRetry={() => void loadMe()} />
      ) : (
        <>
      <section className="rounded-rmd border border-line bg-surface p-5">
        <div className="flex items-center gap-4">
          <Avatar alt={displayName} size={64} />
          <div>
            <p className="text-title font-bold text-ink">{displayName}</p>
            <p className="text-label text-ink-2">{email}</p>
            <span className="mt-1.5 inline-block rounded-full bg-accent-soft px-2.5 py-1 text-micro font-medium text-accent">Super Admin</span>
          </div>
        </div>
        <form onSubmit={saveProfile} className="grid gap-4 pt-6 sm:grid-cols-2">
          <Field label="Display name">
            <input type="text" value={name} onChange={(e) => setName(e.target.value)} className={inputClass} />
          </Field>
          <Field label="Email">
            <input type="email" value={email} disabled className={`${inputClass} opacity-60`} />
          </Field>
          <div className="pt-1 sm:col-span-2">
            <Button type="submit" size="sm" disabled={savingProfile}>
              {savingProfile ? "Saving…" : "Save profile"}
            </Button>
          </div>
        </form>
      </section>

      <section className="mt-4 rounded-rmd border border-line bg-surface p-5">
        <h2 className="pb-4 text-body font-semibold text-ink">Change password</h2>
        <form onSubmit={onChangePassword} className="flex max-w-sm flex-col gap-4" noValidate>
          <Field label="Current password">
            <input type="password" name="current-password" value={current} onChange={(e) => setCurrent(e.target.value)} className={inputClass} autoComplete="current-password" />
          </Field>
          <Field label="New password">
            <input type="password" name="new-password" value={next} onChange={(e) => setNext(e.target.value)} className={inputClass} autoComplete="new-password" />
          </Field>
          <Field label="Confirm new password">
            <input type="password" name="confirm-password" value={confirm} onChange={(e) => setConfirm(e.target.value)} className={inputClass} autoComplete="new-password" />
          </Field>
          {message && (
            <p className={message.ok ? "text-label text-success" : "text-label text-error"}>{message.text}</p>
          )}
          <div>
            <Button type="submit" size="sm">Update password</Button>
          </div>
        </form>
      </section>
        </>
      )}
    </>
  );
}
