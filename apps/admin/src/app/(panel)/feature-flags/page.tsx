"use client";

import { useEffect, useState } from "react";
import { PageHeader } from "@/components/admin/PageHeader";
import { Toggle } from "@/components/admin/form";

type Flag = { id: string; name: string; description: string; rollout: number; enabled: boolean };

export default function FeatureFlagsPage() {
  const [flags, setFlags] = useState<Flag[]>([]);
  const [loading, setLoading] = useState(true);
  useEffect(() => {
    fetch("/api/feature-flags", { cache: "no-store" })
      .then((r) => r.json())
      .then((j) => setFlags(j.flags ?? []))
      .finally(() => setLoading(false));
  }, []);
  async function save(name: string, enabled: boolean, rollout: number) {
    await fetch("/api/feature-flags", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ name, enabled, rollout }) });
  }
  if (loading) return <><PageHeader title="Feature flags" description="Real AppSetting feature: flags" /><p className="py-8 text-center text-micro text-ink-3">Loading…</p></>;
  return (
    <>
      <PageHeader title="Feature flags" description="Real AppSetting  -  no mock" />
      <div className="flex flex-col gap-3">
        {flags.map((flag) => (
          <div key={flag.id} className="flex flex-wrap items-center gap-4 rounded-rmd border border-line bg-surface p-4">
            <div className="min-w-0 flex-1">
              <p className="font-mono text-label font-medium text-ink">{flag.name}</p>
              <p className="pt-0.5 text-micro text-ink-2">{flag.description}</p>
            </div>
            <div className="flex items-center gap-2">
              <label className="text-micro text-ink-3">Rollout</label>
              <input
                type="number"
                min={0}
                max={100}
                defaultValue={flag.rollout}
                onBlur={(e) => save(flag.name, flag.enabled, Number(e.target.value))}
                className="h-8 w-20 rounded-rsm border border-line bg-surface-2 px-2 text-label text-ink focus:border-accent focus:outline-none"
              />
              <span className="text-micro text-ink-3">%</span>
            </div>
            <Toggle checked={flag.enabled} onChange={(v: boolean) => { setFlags((prev) => prev.map((f) => (f.id === flag.id ? { ...f, enabled: v } : f))); save(flag.name, v, flag.rollout); }} />
          </div>
        ))}
      </div>
    </>
  );
}
