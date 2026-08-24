"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { Flame } from "lucide-react";
import { OptimizedImage } from "@/components/ui/OptimizedImage";
import { enqueueEvent } from "@/lib/batch-events";

type WV = { id: string; title: string; thumbnailUrl: string | null; viewCount: number };

export function WeeklyStrip() {
  const [videos, setVideos] = useState<WV[] | null>(null);
  const [theme, setTheme] = useState<string>("Before you buy this week");

  useEffect(() => {
    let cancelled = false;
    fetch("/api/weekly", { cache: "no-store" })
      .then((r) => (r.ok ? r.json() : { videos: [] }))
      .then((j) => {
        if (!cancelled) {
          setVideos(Array.isArray(j.videos) ? j.videos.slice(0, 8) : []);
          if (j.theme) setTheme(j.theme);
        }
      })
      .catch(() => { if (!cancelled) setVideos([]); });
    return () => { cancelled = true; };
  }, []);

  if (!videos || videos.length === 0) return null;

  return (
    <section className="mt-4">
      <div className="flex items-center gap-1.5 px-4">
        <Flame size={14} className="text-accent" />
        <h2 className="text-label font-semibold text-ink">{theme} · Is hafte ka before-you-buy</h2>
      </div>
      <p className="px-4 text-micro text-ink-3">Naya drop har week — dekho phir kharido</p>
      <div className="no-scrollbar mt-2 flex gap-2 overflow-x-auto px-4 pb-2">
        {videos.map((v) => (
          <Link key={v.id} href={`/video/${v.id}`} onClick={() => enqueueEvent({ type: "weekly_click", targetId: v.id, meta: { source: "weekly_strip" }, at: Date.now() })} className="w-32 shrink-0 overflow-hidden rounded-rmd border border-line bg-surface">
            <div className="aspect-[3/4] w-full bg-surface-2">
              {v.thumbnailUrl ? <OptimizedImage src={v.thumbnailUrl} alt="" /> : <div className="h-full w-full bg-surface-2" />}
            </div>
            <div className="p-1.5">
              <p className="line-clamp-2 text-micro font-medium leading-snug text-ink">{v.title}</p>
              <p className="mt-0.5 text-micro tabular-nums text-ink-3">{v.viewCount} views</p>
            </div>
          </Link>
        ))}
      </div>
    </section>
  );
}
