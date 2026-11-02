"use client";

import { useCallback, useEffect, useState } from "react";

type Service = { name: string; status: "operational" | "degraded" | "down"; latency: string; uptime: string };

export function HealthClient() {
  const [services, setServices] = useState<Service[] | null>(null);
  const [at, setAt] = useState<string | null>(null);

  const load = useCallback(async () => {
    try {
      const res = await fetch("/api/health/detailed", { cache: "no-store" });
      if (res.ok) {
        const j = await res.json();
        setServices(j.services);
        setAt(j.generatedAt);
      }
    } catch {
      // Health poll is a live refresh: on failure the previous snapshot stays on screen rather than blanking the grid.
    }
  }, []);

  useEffect(() => {
    const id = setInterval(load, 30000);
    const initial = setTimeout(load, 0);
    return () => {
      clearInterval(id);
      clearTimeout(initial);
    };
  }, [load]);

  if (!services) return <p className="py-10 text-center text-micro text-ink-3">Checking services…</p>;

  return (
    <>
      <div className="grid gap-3 sm:grid-cols-2">
        {services.map((s) => (
          <div key={s.name} className="rounded-rmd border border-line bg-surface p-5">
            <div className="flex items-center justify-between">
              <h2 className="text-body font-semibold text-ink">{s.name}</h2>
              <span className="flex items-center gap-1.5 text-label">
                <span className={s.status === "operational" ? "h-2 w-2 rounded-full bg-success" : s.status === "degraded" ? "h-2 w-2 rounded-full bg-warning" : "h-2 w-2 rounded-full bg-error"} />
                <span className={s.status === "operational" ? "text-success" : s.status === "degraded" ? "text-warning" : "text-error"}>
                  {s.status === "operational" ? "Operational" : s.status === "degraded" ? "Degraded" : "Down"}
                </span>
              </span>
            </div>
            <div className="flex gap-6 pt-3 text-label">
              <div>
                <p className="text-micro text-ink-3">Uptime · live</p>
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
      {at && <p className="pt-3 text-center text-micro text-ink-3">Updated {new Date(at).toLocaleTimeString("en-IN")} · auto-refresh 30s</p>}
    </>
  );
}
