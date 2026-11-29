"use client";

import { useCallback, useEffect, useState } from "react";
import { PageHeader } from "@/components/admin/PageHeader";
import { StatCard } from "@/components/admin/StatCard";
import { Button } from "@/lib/ui/Button";
import { Avatar } from "@/lib/ui/Avatar";
import { reportAdminError } from "@/lib/admin-telemetry";
import { Flag, Sparkles, Video } from "lucide-react";
import Link from "next/link";

const days = ["Mon", "Tue", "Wed", "Thu", "Fri", "Sat", "Sun"];

type Counts = {
  totalUsers: number;
  totalVideos: number;
  totalCreators: number;
  openReports: number;
  totalViews: number;
  weeklyUploads: number[];
  recentActivity: { type: string; text: string; time: string }[];
};

function fmt(n: number) {
  return new Intl.NumberFormat("en-IN", { notation: "compact", maximumFractionDigits: 1 }).format(n);
}

export default function DashboardPage() {
  const [counts, setCounts] = useState<Counts | null>(null);
  const [failed, setFailed] = useState(false);

  const run = useCallback(() => {
    fetch("/api/counts")
      .then((res) => (res.ok ? res.json() : null))
      .then((json) => {
        if (json) setCounts(json);
        else setFailed(true);
      })
      .catch((err) => {
        reportAdminError(err, "dashboard");
        setFailed(true);
      });
  }, []);

  const load = useCallback(() => {
    setFailed(false);
    run();
  }, [run]);

  useEffect(() => {
    run();
  }, [run]);

  const weekly = counts?.weeklyUploads ?? [];
  const max = Math.max(...weekly, 1);
  const activity = counts?.recentActivity ?? [];

  return (
    <>
      <PageHeader title="Dashboard" description="What is happening on Getnayi today" />

      {failed && !counts && (
        <div className="mb-4 flex items-center justify-between gap-3 rounded-rmd border border-line bg-surface p-4" role="alert">
          <p className="text-label text-ink">Couldn&apos;t load dashboard stats.</p>
          <Button variant="secondary" onClick={load}>Try again</Button>
        </div>
      )}

      <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        <StatCard label="Total users" value={counts ? fmt(counts.totalUsers) : " - "} />
        <StatCard label="Videos" value={counts ? fmt(counts.totalVideos) : " - "} />
        <StatCard label="Creators" value={counts ? fmt(counts.totalCreators) : " - "} />
        <StatCard label="Open reports" value={counts ? String(counts.openReports) : " - "} />
      </div>

      <div className="grid gap-4 pt-4 lg:grid-cols-5">
        <section className="rounded-rmd border border-line bg-surface p-4 lg:col-span-3">
          <div className="flex items-center justify-between pb-4">
            <h2 className="text-body font-semibold text-ink">Uploads this week</h2>
            <span className="text-micro text-ink-3">
              {weekly.length ? weekly.reduce((a, b) => a + b, 0) : " - "} total
            </span>
          </div>
          <div className="flex h-40 items-end gap-2">
            {weekly.length === 0 && (
              <div className="flex h-full w-full items-center justify-center text-micro text-ink-3">
                No uploads recorded yet
              </div>
            )}
            {weekly.map((v, i) => (
              <div key={i} className="flex flex-1 flex-col items-center gap-1.5">
                <div
                  className="w-full rounded-t-rsm bg-accent/80"
                  style={{ height: `${Math.round((v / max) * 100)}%` }}
                  title={`${v} uploads`}
                />
                <span className="text-[11px] text-ink-3">{days[i]}</span>
              </div>
            ))}
          </div>
        </section>

        <section className="rounded-rmd border border-line bg-surface p-4 lg:col-span-2">
          <h2 className="pb-3 text-body font-semibold text-ink">Quick actions</h2>
          <div className="flex flex-col gap-2">
            <Link href="/reports">
              <Button variant="secondary" className="justify-start">
                <Flag size={16} /> Review open reports
              </Button>
            </Link>
            <Link href="/moderation">
              <Button variant="secondary" className="justify-start">
                <Video size={16} /> Moderation queue
              </Button>
            </Link>
            <Link href="/creators">
              <Button variant="secondary" className="justify-start">
                <Sparkles size={16} /> Verify creators
              </Button>
            </Link>
          </div>
        </section>
      </div>

      <section className="rounded-rmd border border-line bg-surface p-4 mt-4">
        <h2 className="pb-3 text-body font-semibold text-ink">Recent activity</h2>
        {activity.length === 0 ? (
          <p className="py-8 text-center text-micro text-ink-3">No activity yet</p>
        ) : (
          <ul className="flex flex-col">
            {activity.map((item, i) => (
              <li key={i} className="flex items-center gap-3 border-b border-line py-2.5 last:border-0">
                <Avatar alt={item.text.slice(1, 3)} size={30} />
                <p className="flex-1 text-label text-ink">{item.text}</p>
                <span className="text-micro text-ink-3">{item.time}</span>
              </li>
            ))}
          </ul>
        )}
      </section>
    </>
  );
}
