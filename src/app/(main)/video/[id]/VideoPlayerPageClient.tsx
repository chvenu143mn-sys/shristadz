"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import dynamic from "next/dynamic";
import { useRouter } from "next/navigation";
import { FileQuestion, SearchX, TriangleAlert } from "lucide-react";
import type { VideoPost } from "@/types";
import { VideoPlayerClient } from "./VideoPlayerClient";
import { apiVideo } from "@/features/feed/mappers";
import "@/features/video/video.css";

const ReportSheet = dynamic(() => import("@/components/ReportSheet").then((m) => m.ReportSheet), { ssr: false });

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
  const [failed, setFailed] = useState(false);
  const [attempt, setAttempt] = useState(0);
  const [reportFor, setReportFor] = useState<string | null>(null);
  const runRef = useRef(0);

  const loadVideo = useCallback(() => {
    const run = ++runRef.current;
    setFailed(false);
    fetch(`/api/videos/${id}`)
      .then(
        async (
          r
        ): Promise<{ ok: true; post: VideoPost | null } | { ok: false }> => {
          if (r.status === 404) return { ok: true, post: null };
          if (!r.ok) return { ok: false };
          const json = await r.json();
          return { ok: true, post: json?.video ? apiVideo(json.video) : null };
        }
      )
      .then((res) => {
        if (runRef.current !== run) return;
        if (!res.ok) {
          setFailed(true);
          return;
        }
        setVideo(res.post);
      })
      .catch(() => {
        if (runRef.current !== run) return;
        setFailed(true);
      });
  }, [id]);

  const retry = useCallback(() => {
    setFailed(false);
    setAttempt((a) => a + 1);
  }, []);

  useEffect(() => {
    if (initialVideo) return;
    loadVideo();
    return () => {
      runRef.current += 1;
    };
  }, [initialVideo, loadVideo, attempt]);

  if (failed) {
    return (
      <div className="vp-page">
        <div className="vp-page-error" role="alert">
          <TriangleAlert size={40} strokeWidth={1.5} aria-hidden="true" className="text-ink-3" />
          <p className="vp-page-error-title">Something went wrong</p>
          <p className="vp-page-error-sub">
            We couldn&apos;t load this video  -  check your connection.
          </p>
          <button type="button" onClick={retry} className="vp-btn-back">
            Retry
          </button>
        </div>
      </div>
    );
  }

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
          <FileQuestion size={40} strokeWidth={1.5} aria-hidden="true" className="text-ink-3" />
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
