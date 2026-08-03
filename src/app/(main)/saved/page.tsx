"use client";

import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { Heart, Bookmark } from "lucide-react";
import type { VideoPost } from "@/types";
import { formatCount } from "@/utils/format";
import { apiVideo } from "@/features/feed/mappers";

export default function SavedPage() {
  const router = useRouter();
  const [saved, setSaved] = useState<VideoPost[]>([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    let cancelled = false;
    fetch("/api/saved")
      .then((r) => (r.ok ? r.json() : null))
      .then((json) => {
        if (cancelled) return;
        setSaved((json?.videos ?? []).map(apiVideo));
      })
      .catch(() => {})
      .finally(() => {
        if (!cancelled) setLoading(false);
      });
    return () => {
      cancelled = true;
    };
  }, []);

  return (
    <main className="min-h-[100dvh] pb-[calc(76px+env(safe-area-inset-bottom))]">
      <header
        className="sticky top-0 z-30 flex items-center justify-between border-b border-line bg-bg/85 px-4 py-3 backdrop-blur-xl"
        style={{ paddingTop: "calc(12px + env(safe-area-inset-top))" }}
      >
        <h1 className="text-title">Saved</h1>
        <span className="text-caption text-ink-3 tabular-nums">{saved.length}</span>
      </header>

      {loading ? (
        <div className="flex items-center justify-center py-28 text-caption text-ink-3">
          Loading…
        </div>
      ) : saved.length === 0 ? (
        <div className="flex flex-col items-center justify-center py-28 text-center">
          <div className="flex h-14 w-14 items-center justify-center rounded-full bg-surface-2 text-ink-3">
            <Bookmark size={24} strokeWidth={1.75} />
          </div>
          <p className="mt-4 text-headline">No saved videos</p>
          <p className="mt-1 max-w-[240px] text-body text-ink-3">
            Videos you save will appear here.
          </p>
        </div>
      ) : (
        <div className="grid grid-cols-3 gap-0.5 pt-0.5">
          {saved.map((v) => (
            <button
              key={v.id}
              type="button"
              onClick={() => router.push(`/feed?v=${v.id}`)}
              className="group relative aspect-[3/4] overflow-hidden bg-surface-2"
              aria-label={`${v.product.title}, ${formatCount(v.likes)} likes`}
            >
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img
                src={v.posterUrl}
                alt=""
                className="h-full w-full object-cover transition-transform duration-state ease-calm group-active:scale-[0.98]"
              />
              <div className="absolute inset-x-0 bottom-0 bg-gradient-to-t from-black/70 to-transparent p-1.5">
                <div className="flex items-center gap-1 text-micro text-ink">
                  <Heart size={10} strokeWidth={2} fill="currentColor" className="text-like" />
                  <span className="tabular-nums">{formatCount(v.likes)}</span>
                </div>
              </div>
            </button>
          ))}
        </div>
      )}
    </main>
  );
}
