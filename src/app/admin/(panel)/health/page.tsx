import { PageHeader } from "@/components/admin/PageHeader";

const services = [
  { name: "API", status: "operational", uptime: "99.98%", latency: "42ms" },
  { name: "Supabase Postgres", status: "operational", uptime: "99.99%", latency: "8ms" },
  { name: "Bunny Stream", status: "operational", uptime: "99.95%", latency: "110ms" },
  { name: "Supabase Auth", status: "degraded", uptime: "99.81%", latency: "230ms" },
];

export default function HealthPage() {
  return (
    <>
      <PageHeader title="System health" description="Service status and uptime" />

      <div className="grid gap-3 sm:grid-cols-2">
        {services.map((s) => (
          <div key={s.name} className="rounded-rmd border border-line bg-surface p-5">
            <div className="flex items-center justify-between">
              <h2 className="text-body font-semibold text-ink">{s.name}</h2>
              <span className="flex items-center gap-1.5 text-label">
                <span className={s.status === "operational" ? "h-2 w-2 rounded-full bg-emerald-400" : "h-2 w-2 rounded-full bg-amber-400"} />
                <span className={s.status === "operational" ? "text-emerald-400" : "text-amber-400"}>
                  {s.status === "operational" ? "Operational" : "Degraded"}
                </span>
              </span>
            </div>
            <div className="flex gap-6 pt-3 text-label">
              <div>
                <p className="text-micro text-ink-3">Uptime · 30d</p>
                <p className="pt-0.5 font-medium text-ink">{s.uptime}</p>
              </div>
              <div>
                <p className="text-micro text-ink-3">Latency</p>
                <p className="pt-0.5 font-medium text-ink">{s.latency}</p>
              </div>
            </div>
          </div>
        ))}
      </div>

      <section className="mt-4 rounded-rmd border border-line bg-surface p-5">
        <h2 className="pb-2 text-body font-semibold text-ink">Last incident</h2>
        <p className="text-label text-ink">Elevated Auth latency — 25 Jul 2026, 22:10–22:48 IST</p>
        <p className="pt-1 text-micro text-ink-3">
          OAuth token refresh slowdown affecting Google sign-ins. Resolved upstream by Supabase. No data loss.
        </p>
      </section>
    </>
  );
}
