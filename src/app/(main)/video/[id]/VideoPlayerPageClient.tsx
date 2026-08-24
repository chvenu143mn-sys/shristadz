"use client";

import { useEffect, useState } from "react";
import dynamic from "next/dynamic";
import { useRouter } from "next/navigation";
import { SearchX } from "lucide-react";
import type { VideoPost } from "@/types";
import { VideoPlayerClient } from "./VideoPlayerClient";
import { apiVideo } from "@/features/feed/mappers";

const ReportSheet = dynamic(() => import("@/features/feed/components/ReportSheet").then((m) => m.ReportSheet), { ssr: false });

export type SocialProof = {
  weeklyViewers: number;
  weeklyShares: number;
  weeklyStoreClicks: number;
};

export function VideoPlayerPageClient({
  id,
  initialVideo,
  socialProof,
}: {
  id: string;
  initialVideo: VideoPost | null;
  socialProof?: SocialProof | null;
}) {
  const router = useRouter();

  const [video, setVideo] = useState<VideoPost | null | undefined>(initialVideo === null ? undefined : initialVideo);
  const [reportFor, setReportFor] = useState<string | null>(null);

  useEffect(() => {
    if (initialVideo) return;
    let cancelled = false;
    fetch(`/api/videos/${id}`)
      .then((r) => (r.ok ? r.json() : null))
      .then((json) => {
        if (cancelled) return;
        setVideo(json?.video ? apiVideo(json.video) : null);
      })
      .catch(() => {
        if (!cancelled) setVideo(null);
      });
    return () => {
      cancelled = true;
    };
  }, [id, initialVideo]);

  if (video === undefined) {
    return (
      <main className="relative flex min-h-[100dvh] flex-col bg-bg">
        <div className="flex flex-1 flex-col items-center justify-center px-6 text-center">
          <p className="text-caption text-ink-3">Loading…</p>
        </div>
      </main>
    );
  }

  if (video === null) {
    return (
      <main className="relative flex min-h-[100dvh] flex-col bg-bg">
        <div className="flex flex-1 flex-col items-center justify-center px-6 text-center">
          <SearchX size={24} strokeWidth={1.75} className="mb-4 text-ink-3" aria-hidden />
          <p className="text-headline text-ink">Video not found</p>
          <p className="mt-1.5 text-body text-ink-3">It may have been removed or the link is broken.</p>
          <button
            type="button"
            onClick={() => router.push("/feed")}
            className="mt-6 rounded-full bg-white px-5 py-2.5 text-label font-semibold text-black transition-colors duration-state ease-calm hover:bg-white/90 active:scale-[0.98]"
          >
            Back to feed
          </button>
        </div>
      </main>
    );
  }

  return (
    <>
      <VideoPlayerClient post={video} socialProof={socialProof ?? null} />
      <ReportSheet videoId={reportFor} onOpenChange={() => setReportFor(null)} />
    </>
  );
}
