"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { Button } from "@/lib/ui/Button";
import { Field, inputClass } from "@/components/admin/form";

/**
 * Browser unlock form for the admin gate. Paste the ADMIN_ACCESS_KEY once  - 
 * it is sent in the Authorization header (never in a URL); the gate then hands
 * back a single-use token that sets the 24h cookie.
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
      // First request: POST /gate to get token
      const res1 = await fetch("/gate", {
        method: "POST",
        headers: { Authorization: `Bearer ${trimmed}` },
      });

      if (res1.status === 429) {
        setError("Too many attempts. Wait 10 minutes and try again.");
        return;
      }
      if (res1.status === 401) {
        setError("That key isn't valid. Check it and try again.");
        return;
      }
      if (!res1.ok) {
        setError(`Failed (${res1.status}). Try again.`);
        return;
      }

      // Get the redirect location for the token
      const redirect1 = res1.headers.get("location");
      if (!redirect1) {
        setError("No redirect received. Try again.");
        return;
      }

      // Follow to GET /gate?token=xxx
      const res2 = await fetch(redirect1, {
        method: "GET",
      });

      if (res2.status === 429) {
        setError("Too many attempts. Wait 10 minutes and try again.");
        return;
      }
      if (res2.status === 401) {
        setError("Token invalid or expired. Try again.");
        return;
      }
      if (!res2.ok) {
        setError(`Failed (${res2.status}). Try again.`);
        return;
      }

      // Got cookie, now follow to dashboard
      const redirect2 = res2.headers.get("location");
      if (redirect2 && redirect2.includes("/dashboard")) {
        window.location.href = redirect2;
        return;
      }

      router.push("/dashboard");
      router.refresh();
    } catch (err) {
      console.error("Gate unlock error:", err);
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
            Paste your access key. It sets a cookie valid for 24h.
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