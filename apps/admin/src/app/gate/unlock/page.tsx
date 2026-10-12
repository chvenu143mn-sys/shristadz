"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { Button } from "@/components/ui/Button";
import { Field, inputClass } from "@/components/admin/form";

/**
 * Browser unlock form for the admin gate. Paste the ADMIN_ACCESS_KEY once —
 * it is sent as an Authorization header (never in a URL), exchanged for a
 * single-use token, and the gate cookie is set. Valid for 24h afterwards.
 */
export default function GateUnlockPage() {
  const router = useRouter();
  const [key, setKey] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  const unlock = async (e: React.FormEvent) => {
    e.preventDefault();
    const trimmed = key.trim();
    if (!trimmed) {
      setError("Paste your access key first.");
      return;
    }
    setBusy(true);
    setError(null);
    try {
      const res = await fetch("/gate", {
        method: "POST",
        headers: { Authorization: `Bearer ${trimmed}` },
      });
      if (res.status === 429) {
        setError("Too many attempts. Wait 10 minutes and try again.");
        return;
      }
      if (res.status === 401) {
        setError("That key isn't valid. Check it and try again.");
        return;
      }
      if (!res.ok) {
        // 404/410 here means the one-time token expired or was already used
        // on the followed redirect — retrying the form mints a fresh one.
        setError("That attempt expired. Try again.");
        return;
      }
      // fetch follows the 303 to /gate?token=… (which sets the cookie) and
      // then to /dashboard. Landing there means the cookie is set.
      router.push("/dashboard");
      router.refresh();
    } catch {
      setError("Network error. Check your connection and try again.");
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="flex min-h-screen items-center justify-center bg-bg px-4">
      <div className="w-full max-w-sm rounded-rlg border border-line bg-surface p-8">
        <div className="flex flex-col items-center pb-6">
          <span className="flex h-11 w-11 items-center justify-center rounded-rmd bg-accent text-xl font-bold text-accent-ink">G</span>
          <h1 className="pt-4 text-title font-bold text-ink">Unlock admin</h1>
          <p className="pt-1 text-center text-label text-ink-2">
            Paste your access key. It stays in this browser tab and is never put in a URL.
          </p>
        </div>
        <form onSubmit={unlock} className="flex flex-col gap-4" noValidate>
          <Field label="Access key">
            <input
              type="password"
              value={key}
              onChange={(e) => setKey(e.target.value)}
              placeholder="Paste key"
              className={inputClass}
              autoComplete="off"
              required
              autoFocus
            />
          </Field>
          {error && <p className="text-micro font-medium text-error" role="alert">{error}</p>}
          <Button type="submit" fullWidth disabled={busy || !key.trim()}>
            {busy ? "Unlocking…" : "Unlock"}
          </Button>
        </form>
        <p className="pt-5 text-center text-micro text-ink-3">
          Unlock lasts 24 hours on this browser.
        </p>
      </div>
    </div>
  );
}
