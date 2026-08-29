"use client";
import { Camera, Play, Video as VideoIcon } from "lucide-react";
import { DiscoveryPath } from "@/components/illustrations/DiscoveryPath";

export function VideoSection({
  videoFile,
  videoPreview,
  coverPreview,
  videoDuration,
  phase,
  progress,
  onPickVideo,
}: {
  videoFile: File | null;
  videoPreview: string | null;
  coverPreview: string | null;
  videoDuration: string;
  phase: string;
  progress: number | null;
  onPickVideo: () => void;
}) {
  return (
    <section className="up-section" style={{ paddingTop: 0 }}>
      <h2 className="up-section-label">Video</h2>
      {videoFile && videoPreview ? (
        <>
          <div className="up-previewWrap">
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img src={coverPreview ?? videoPreview} alt="" />
            <div className="up-previewScrim" />
            <span className="up-previewPlay">
              <Play size={28} strokeWidth={1.75} fill="currentColor" />
            </span>
            {videoDuration && <span className="up-durationBadge">{videoDuration}</span>}
          </div>
          <div className="up-replaceRow">
            <button type="button" onClick={onPickVideo} className="up-btn up-btn--secondary up-btn--pill">
              <VideoIcon size={14} strokeWidth={1.75} />
              Replace video
            </button>
          </div>
          {phase === "uploading" && progress != null && (
            <div className="up-progress" aria-label={`Upload ${progress}%`}>
              <div className="up-progressFill" style={{ width: `${progress}%` }} />
            </div>
          )}
        </>
      ) : (
        <button type="button" onClick={onPickVideo} className="up-dropzone">
          <DiscoveryPath size={120} animate={false} variant="upload" />
          <span className="up-dropzone-title">Choose your video</span>
          <span className="up-dropzone-sub">MP4 or MOV, up to a few minutes</span>
        </button>
      )}
    </section>
  );
}
