import { PageHeader } from "@/components/admin/PageHeader";
import { StatCard } from "@/components/admin/StatCard";

export default function StoragePage() {
  const usedPct = 61;
  return (
    <>
      <PageHeader title="Storage" description="Media storage and CDN usage" />

      <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        <StatCard label="Total storage" value="1 TB" />
        <StatCard label="Used" value="612 GB" delta="61% of quota" up />
        <StatCard label="Videos" value="540 GB" />
        <StatCard label="Images & assets" value="72 GB" />
      </div>

      <section className="mt-4 rounded-rmd border border-line bg-surface p-5">
        <h2 className="pb-4 text-body font-semibold text-ink">Usage</h2>
        <div className="h-3 w-full overflow-hidden rounded-full bg-white/8">
          <div className="h-full rounded-full bg-accent" style={{ width: `${usedPct}%` }} />
        </div>
        <div className="flex justify-between pt-2 text-micro text-ink-3">
          <span>612 GB used</span>
          <span>388 GB free</span>
        </div>
        <div className="mt-5 flex flex-col gap-3">
          {[
            { label: "Videos (HLS + originals)", gb: 540, pct: 88 },
            { label: "Thumbnails & avatars", gb: 52, pct: 9 },
            { label: "CMS assets", gb: 20, pct: 3 },
          ].map((row) => (
            <div key={row.label}>
              <div className="flex justify-between pb-1 text-label">
                <span className="text-ink">{row.label}</span>
                <span className="text-ink-2">{row.gb} GB</span>
              </div>
              <div className="h-1.5 w-full overflow-hidden rounded-full bg-white/8">
                <div className="h-full rounded-full bg-accent/70" style={{ width: `${row.pct}%` }} />
              </div>
            </div>
          ))}
        </div>
      </section>

      <section className="mt-4 rounded-rmd border border-line bg-surface p-5">
        <h2 className="pb-3 text-body font-semibold text-ink">Bunny CDN</h2>
        <div className="grid gap-3 sm:grid-cols-3">
          <div className="rounded-rsm border border-line bg-surface-2 p-3">
            <p className="flex items-center gap-1.5 text-label text-ink">
              <span className="h-2 w-2 rounded-full bg-emerald-400" /> Operational
            </p>
            <p className="pt-1 text-micro text-ink-3">All regions healthy</p>
          </div>
          <div className="rounded-rsm border border-line bg-surface-2 p-3">
            <p className="text-label text-ink">94.2% hit rate</p>
            <p className="pt-1 text-micro text-ink-3">Cache efficiency, 7 days</p>
          </div>
          <div className="rounded-rsm border border-line bg-surface-2 p-3">
            <p className="text-label text-ink">Mumbai + Singapore</p>
            <p className="pt-1 text-micro text-ink-3">Primary regions</p>
          </div>
        </div>
      </section>
    </>
  );
}
