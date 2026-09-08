"use client";

import { useEffect, useState } from "react";
import dynamic from "next/dynamic";
import { useRouter } from "next/navigation";
import { SearchX } from "lucide-react";
import type { VideoPost } from "@/types";
import { VideoPlayerClient } from "./VideoPlayerClient";
import { apiVideo } from "@/features/feed/mappers";
import "@/features/video/video.css";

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
      <div className="vp-page">
        <div className="vp-page-loading" aria-busy="true" aria-label="Loading video">
          <div className="vp-skel" aria-hidden />
        </div>
      </div>
    );
  }

  if (video === null) {
    return (
      <div className="vp-page">
        <div className="vp-page-error">
          <SearchX size={24} strokeWidth={1.75} style={{ marginBottom: 16, color: "rgba(255,255,255,.48)" }} aria-hidden />
          <p className="vp-page-error-title">Video not found</p>
          <p className="vp-page-error-sub">It may have been removed or the link is broken.</p>
          <button type="button" onClick={() => router.push("/feed")} className="vp-btn-back">
            Back to feed
          </button>
        </div>
      </div>
    );
  }

  return (
    <>
      <VideoPlayerClient post={video} socialProof={socialProof ?? null} />
      <ReportSheet videoId={reportFor} onOpenChange={() => setReportFor(null)} />
    </>
  );
}
