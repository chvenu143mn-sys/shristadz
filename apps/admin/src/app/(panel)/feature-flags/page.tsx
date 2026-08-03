"use client";

import { PageHeader } from "@/components/admin/PageHeader";
import { Toggle } from "@/components/admin/form";

const featureFlags = [
  { id: "ff1", name: "live_shopping", description: "Host live shopping sessions with real-time product pins", rollout: 100, enabled: true },
  { id: "ff2", name: "ai_product_tagger", description: "Auto-tag products in videos using vision models", rollout: 25, enabled: true },
  { id: "ff3", name: "creator_affiliate", description: "Creator affiliate links with tiered commission", rollout: 0, enabled: false },
  { id: "ff4", name: "brand_campaigns", description: "Self-serve brand campaign builder", rollout: 50, enabled: true },
  { id: "ff5", name: "one_tap_checkout", description: "Express checkout for tagged products", rollout: 0, enabled: false },
];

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
            <Toggle defaultChecked={flag.enabled} />
          </div>
        ))}
      </div>
    </>
  );
}
