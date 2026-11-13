"use client";

import { useCallback, useEffect, useState } from "react";
import { Store } from "lucide-react";

export function BrandFeaturesToggle() {
  const [enabled, setEnabled] = useState<boolean | null>(null);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const load = useCallback(async () => {
    try {
      const res = await fetch("/api/settings/brand-features", { cache: "no-store" });
      const json = await res.json().catch(() => null);
      if (res.ok && json && typeof json.enabled === "boolean") {
        setEnabled(json.enabled);
      }
    } catch {
      setEnabled(false);
    }
  }, []);

  useEffect(() => {
    void load();
  }, [load]);

  async function toggle(next: boolean) {
    setSaving(true);
    setError(null);
    try {
      const res = await fetch("/api/settings/brand-features", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ enabled: next }),
      });
      const json = await res.json().catch(() => null);
      if (!res.ok) throw new Error(json?.error ?? "save failed");
      setEnabled(next);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to save");
    } finally {
      setSaving(false);
    }
  }

  return (
    <section className="mt-4 rounded-rmd border border-line bg-surface p-5">
      <h2 className="pb-2 text-body font-semibold text-ink">Brand features</h2>
      <p className="pb-4 text-label text-ink-2">
        Master switch for all brand surfaces (brand application, brand manage, public brand profiles,
        brand deals analytics). When off, those pages are unreachable for everyone.
      </p>
      <div className="flex items-center gap-3">
        <button
          type="button"
          role="switch"
          aria-checked={enabled === true}
          disabled={saving || enabled === null}
          onClick={() => void toggle(enabled !== true)}
          className={`relative inline-flex h-6 w-11 items-center rounded-full transition-colors ${
            enabled === true ? "bg-accent" : "bg-line-strong"
          }`}
        >
          <span
            className={`inline-block h-5 w-5 transform rounded-full bg-white transition-transform ${
              enabled === true ? "translate-x-5" : "translate-x-0.5"
            }`}
          />
        </button>
        <span className="text-body text-ink">
          {enabled === null ? "Loading…" : enabled ? "Brand features ON" : "Brand features OFF"}
        </span>
        {saving && <span className="text-label text-ink-2">Saving…</span>}
        {error && <span className="text-label text-error">{error}</span>}
      </div>
      <div className="mt-4 flex flex-wrap gap-2 text-label text-ink-2">
        <span className="inline-flex items-center gap-1.5">
          <Store size={15} /> {enabled === true ? "Enabled — brand pages are live." : "Disabled — brand pages redirect away."}
        </span>
      </div>
    </section>
  );
}
