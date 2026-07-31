"use client";

import { PageHeader } from "@/components/admin/PageHeader";
import { Toggle } from "@/components/admin/form";
import { featureFlags } from "@/lib/mock/admin";

export default function FeatureFlagsPage() {

  return (
    <>
      <PageHeader title="Feature flags" description="Gradual rollouts and experiments" />

      <div className="flex flex-col gap-3">
        {featureFlags.map((flag) => (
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
                className="h-8 w-20 rounded-rsm border border-line bg-surface-2 px-2 text-label text-ink focus:border-accent focus:outline-none"
              />
              <span className="text-micro text-ink-3">%</span>
            </div>
            <Toggle
              defaultChecked={flag.enabled}
            />
          </div>
        ))}
      </div>
    </>
  );
}
