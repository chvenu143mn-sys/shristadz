"use client";

import { useMemo, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { ChevronRight } from "lucide-react";
import type { FullAnalytics } from "@/lib/analytics/payload";
import { colors as C } from "@/design-system";

const METRICS = [
  { key: "views", label: "Views" },
  { key: "watchSec", label: "Watch time" },
  { key: "completionPct", label: "Completion" },
  { key: "saves", label: "Saves" },
  { key: "storeClicks", label: "Store clicks" },
] as const;
type MetricKey = (typeof METRICS)[number]["key"];

function fmt(n: number): string {
  if (n >= 1_000_000) return `${(n / 1_000_000).toFixed(1)}M`;
  if (n >= 1_000) return `${(n / 1_000).toFixed(1)}k`;
  return String(n);
}

function fmtWatch(sec: number): string {
  if (sec >= 3600) return `${Math.floor(sec / 3600)}h`;
  if (sec >= 60) return `${Math.floor(sec / 60)}m`;
  return `${sec}s`;
}

export function AllVideos({ data }: { data: FullAnalytics }) {
  const [metric, setMetric] = useState<MetricKey>("views");
  const router = useRouter();
  const videos = data.top ?? [];

  const rows = useMemo(() => {
    const val = (v: (typeof videos)[number]): number =>
      metric === "completionPct" ? v.completionPct : (v[metric] ?? 0);
    return [...videos].sort((a, b) => val(b) - val(a));
  }, [videos, metric]);

  const max = rows.length > 0 ? Math.max(1, ...rows.map((r) => (metric === "completionPct" ? r.completionPct : (r[metric] ?? 0)))) : 1;

  return (
    <div className="flex flex-col gap-5">
      <div>
        <h2 className="text-[24px] font-bold tracking-tight text-ink">All videos</h2>
        <p className="mt-1 text-label text-ink-3">{videos.length} videos · {data.range.label} · tap a video for per-video analytics</p>
      </div>

      <div className="flex flex-wrap gap-2">
        {METRICS.map((m) => (
          <button
            key={m.key}
            type="button"
            onClick={() => setMetric(m.key)}
            className={`rounded-full px-3.5 py-1.5 text-label font-semibold transition-colors ${metric === m.key ? "" : "border border-line text-ink-3 hover:text-ink"}`}
            style={metric === m.key ? { background: C.ink, color: C.bg } : undefined}
          >
            {m.label}
          </button>
        ))}
      </div>

      <div className="hidden overflow-x-auto rounded-rmd border border-line bg-surface lg:block">
        <table className="w-full text-left text-label">
          <thead>
            <tr className="border-b border-line text-caption text-ink-4">
              <th className="px-4 py-3 font-medium">Video</th>
              <th className="px-4 py-3 font-medium">Rank</th>
              <th className="px-4 py-3 text-right font-medium">{METRICS.find((m) => m.key === metric)?.label}</th>
              <th className="px-4 py-3 text-right font-medium">Views</th>
              <th className="px-4 py-3 text-right font-medium">Avg watch</th>
              <th className="px-4 py-3 text-right font-medium">Completion</th>
              <th className="px-4 py-3 text-right font-medium">Opens</th>
              <th className="px-4 py-3 text-right font-medium">Clicks</th>
            </tr>
          </thead>
          <tbody>
            {rows.map((v, i) => (
              <tr
                key={v.videoId}
                className="cursor-pointer border-b border-line/50 last:border-0 hover:bg-surface-2"
                onClick={() => router.push(`/settings/media/${v.videoId}/analytics`)}
              >
                <td className="px-4 py-3">
                  <span className="font-semibold text-ink">{v.title || "Untitled video"}</span>
                </td>
                <td className="px-4 py-3 text-ink-4">{i + 1}</td>
                <td className="px-4 py-3 text-right font-semibold text-ink">
                  {metric === "watchSec" ? fmtWatch(v.watchSec) : metric === "completionPct" ? `${v.completionPct}%` : fmt(v[metric] ?? 0)}
                </td>
                <td className="px-4 py-3 text-right text-ink-2">{fmt(v.views)}</td>
                <td className="px-4 py-3 text-right text-ink-2">{fmtWatch(v.watchSec)}</td>
                <td className="px-4 py-3 text-right text-ink-2">{v.completionPct}%</td>
                <td className="px-4 py-3 text-right text-ink-2">{fmt(v.productOpens ?? 0)}</td>
                <td className="px-4 py-3 text-right text-ink-2">{fmt(v.storeClicks ?? 0)}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>

      {/* Mobile list */}
      <div className="overflow-hidden rounded-rmd border border-line bg-surface lg:hidden">
        {rows.map((v, i) => {
          const raw = metric === "completionPct" ? v.completionPct : (v[metric] ?? 0);
          return (
            <Link
              key={v.videoId}
              href={`/settings/media/${v.videoId}/analytics`}
              className="flex items-center gap-3 border-b border-line/50 px-4 py-3.5 last:border-0"
            >
              <span className="w-5 text-label font-bold text-ink-4">{i + 1}</span>
              <div className="min-w-0 flex-1">
                <div className="truncate text-label font-semibold text-ink">{v.title || "Untitled video"}</div>
                <div className="mt-1.5 h-1.5 overflow-hidden rounded-full bg-surface-3">
                  <div className="h-full rounded-full" style={{ width: `${Math.max(3, Math.round((raw / max) * 100))}%`, background: C.accent }} />
                </div>
              </div>
              <div className="text-right">
                <div className="text-label font-bold text-ink">{metric === "watchSec" ? fmtWatch(v.watchSec) : metric === "completionPct" ? `${v.completionPct}%` : fmt(raw)}</div>
                <div className="text-caption text-ink-4">{fmt(v.views)} views</div>
              </div>
              <ChevronRight size={16} className="text-ink-4" />
            </Link>
          );
        })}
      </div>
    </div>
  );
}
