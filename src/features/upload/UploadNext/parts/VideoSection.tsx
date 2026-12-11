"use client";
import { useState } from "react";
import { Video as VideoIcon, Upload } from "lucide-react";
import { colors } from "@/design-system";

export function VideoSection({
  videoFile,
  videoPreview,
  coverPreview,
  videoDuration,
  phase,
  progress,
  onPickVideo,
  onPickFile,
}: {
  videoFile: File | null;
  videoPreview: string | null;
  coverPreview: string | null;
  videoDuration: string;
  phase: string;
  progress: number | null;
  onPickVideo: () => void;
  onPickFile?: (file: File) => void;
}) {
  const [dragging, setDragging] = useState(false);
  return (
    <section className="up-section" style={{ paddingTop: 0 }}>
      <h2 className="up-section-label">Video</h2>
      {videoFile && videoPreview ? (
        <>
          <div className="up-previewWrap" style={{ background: colors.surface }}>
            {/* eslint-disable-next-line jsx-a11y/media-has-caption */}
            <video src={videoPreview} controls playsInline style={{ width: "100%", height: "100%", objectFit: "cover" }} />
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
              <div className="up-progressFill" style={{ transform: `scaleX(${progress / 100})`, width: "100%" }} />
            </div>
          )}
        </>
      ) : (
        <div
          role="button"
          tabIndex={0}
          aria-label="Choose your video  -  or drag and drop a video file"
          onClick={onPickVideo}
          onKeyDown={(e) => {
            if (e.key === "Enter" || e.key === " ") {
              e.preventDefault();
              onPickVideo();
            }
          }}
          onDragOver={(e) => {
            if (!onPickFile || e.dataTransfer.types.indexOf("Files") === -1) return;
            e.preventDefault();
            setDragging(true);
          }}
          onDragLeave={() => setDragging(false)}
          onDrop={(e) => {
            if (!onPickFile) return;
            e.preventDefault();
            setDragging(false);
            const file = e.dataTransfer.files?.[0];
            if (file) onPickFile(file);
          }}
          className={dragging ? "up-dropzone up-dropzone--drag" : "up-dropzone"}
        >
          <div style={{width:60,height:60,borderRadius:"var(--radius-rmd)",display:'grid',placeItems:'center',background:colors.surface,border:'1px solid var(--color-line)'}} aria-hidden><Upload size={27} strokeWidth={1.75} style={{color:'var(--color-ink3)'}} /></div>
          <span className="up-dropzone-title">Choose your video</span>
          <span className="up-dropzone-sub">MP4 or MOV · or drag and drop a file here</span>
        </div>
      )}
    </section>
  );
}
