"use client";

import { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import { ArrowRight } from "lucide-react";
import { PageHeader } from "@/components/admin/PageHeader";
import { StatCard } from "@/components/admin/StatCard";
import { Button } from "@/lib/ui/Button";
import { reportAdminError } from "@/lib/admin-telemetry";

type Analytics = {
  dailyActiveUsers: number[];
  dailySignups: number[];
  topCategories: { name: string; share: number }[];
  topVideos: { caption: string; creator: { name: string } | null; category: string; views: number }[];
};

function fmt(n: number) {
  return new Intl.NumberFormat("en-IN", { notation: "compact", maximumFractionDigits: 1 }).format(n);
}

export default function AnalyticsPage() {
  const [data, setData] = useState<Analytics | null>(null);
  const [error, setError] = useState("");

  const load = useCallback(() => {
    setError("");
    fetch("/api/analytics")
      .then((res) => (res.ok ? res.json() : null))
      .then((json) => {
        if (json) setData(json);
        else setError("Could not load analytics.");
      })
      .catch((err) => {
        reportAdminError(err, "analytics");
        setError("Could not load analytics. Check your connection and try again.");
      });
  }, []);

  useEffect(() => {
    const t = setTimeout(load, 250);
    return () => clearTimeout(t);
  }, [load]);

  const daus = data?.dailyActiveUsers ?? [];
  const signups = data?.dailySignups ?? [];
  const max = Math.max(...signups, 1);
  const totalSignups = signups.reduce((a, b) => a + b, 0);
  const topCategories = data?.topCategories ?? [];
  const topVideos = data?.topVideos ?? [];

  return (
    <>
      <PageHeader title="Analytics" description="Platform usage over the last 14 days">
        <Link href="/cohorts" className="inline-flex items-center gap-1.5 rounded-full border border-line bg-surface px-3 py-1.5 text-micro font-medium text-ink-2 hover:text-ink">
          D7 retention <ArrowRight size={13} />
        </Link>
      </PageHeader>

      {error && (
        <div className="mb-4 flex flex-wrap items-center justify-between gap-3 rounded-rmd border border-line bg-surface p-4" role="alert">
          <p className="text-label text-ink">{error}</p>
          <Button variant="secondary" size="sm" onClick={load}>Retry</Button>
        </div>
      )}

      <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        <StatCard label="Daily active users" value={data ? fmt(daus[daus.length - 1] ?? 0) : " - "} />
        <StatCard label="Top video views" value={data && topVideos[0] ? fmt(topVideos[0].views) : " - "} />
        <StatCard label="Top category" value={topCategories[0]?.name ?? " - "} />
        <StatCard label="New signups (14d)" value={data ? fmt(totalSignups) : " - "} />
      </div>

      <section className="mt-4 rounded-rmd border border-line bg-surface p-4">
        <h2 className="pb-4 text-body font-semibold text-ink">New users per day</h2>
        <div className="flex h-36 items-end gap-1.5">
          {signups.length === 0 && (
            <div className="flex h-full w-full items-center justify-center text-micro text-ink-3">
              No signup data yet
            </div>
          )}
          {signups.map((v, i) => (
            <div
              key={i}
              className="flex-1 rounded-t-rsm bg-accent/70"
              style={{ height: `${Math.round((v / max) * 100)}%` }}
              title={`${v} signups`}
            />
          ))}
        </div>
        <div className="flex justify-between pt-1.5 text-[11px] text-ink-3">
          <span>14 days ago</span>
          <span>Today</span>
        </div>
      </section>

      <div className="grid gap-4 pt-4 lg:grid-cols-2">
        <section className="rounded-rmd border border-line bg-surface p-4">
          <h2 className="pb-4 text-body font-semibold text-ink">Top categories</h2>
          {topCategories.length === 0 ? (
            <p className="py-8 text-center text-micro text-ink-3">No category data yet</p>
          ) : (
            <ul className="flex flex-col gap-3">
              {topCategories.map((cat) => (
                <li key={cat.name}>
                  <div className="flex items-center justify-between pb-1 text-label">
                    <span className="text-ink">{cat.name}</span>
                    <span className="text-ink-2">{cat.share}%</span>
                  </div>
                  <div className="h-1.5 w-full overflow-hidden rounded-full bg-white/8">
                    <div className="h-full rounded-full bg-accent/80" style={{ width: `${cat.share}%` }} />
                  </div>
                </li>
              ))}
            </ul>
          )}
        </section>

        <section className="rounded-rmd border border-line bg-surface p-4">
          <h2 className="pb-3 text-body font-semibold text-ink">Top videos</h2>
          {topVideos.length === 0 ? (
            <p className="py-8 text-center text-micro text-ink-3">No video data yet</p>
          ) : (
            <ul className="flex flex-col">
              {topVideos.map((video, i) => (
                <li key={i} className="flex items-center gap-3 border-b border-line py-2.5 last:border-0">
                  <span className="w-5 text-center text-micro font-semibold text-ink-3">{i + 1}</span>
                  <p className="flex-1 truncate text-label text-ink">{video.caption}</p>
                  <span className="text-micro text-ink-2">
                    {video.creator?.name ?? " - "}
                    {video.category && video.category !== " - " ? <span className="text-ink-3"> · {video.category}</span> : null}
                  </span>
                  <span className="text-micro font-semibold text-ink">{video.views.toLocaleString()}</span>
                </li>
              ))}
            </ul>
          )}
        </section>
      </div>
    </>
  );
}
