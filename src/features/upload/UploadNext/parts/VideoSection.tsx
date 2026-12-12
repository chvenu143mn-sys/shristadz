"use client";
import { useState } from "react";
import { Upload } from "lucide-react";
import { CoverSection } from "./CoverSection";

function fileSize(bytes: number) {
  const mb = bytes / (1024 * 1024);
  return mb >= 1 ? `${mb.toFixed(mb >= 10 ? 0 : 1)} MB` : `${Math.max(1, Math.round(bytes / 1024))} KB`;
}

export function VideoSection({
  videoFile,
  videoPreview,
  coverPreview,
  videoDuration,
  phase,
  progress,
  onPickVideo,
  onPickCover,
  onPickFile,
}: {
  videoFile: File | null;
  videoPreview: string | null;
  coverPreview: string | null;
  videoDuration: string;
  phase: string;
  progress: number | null;
  onPickVideo: () => void;
  onPickCover: () => void;
  onPickFile?: (file: File) => void;
}) {
  const [dragging, setDragging] = useState(false);
  return (
    <section className="up-clip">
      <h2 className="sr-only">Video</h2>
      {videoFile && videoPreview ? (
        <>
          <div className="up-clip__frame">
            {/* eslint-disable-next-line jsx-a11y/media-has-caption */}
            <video src={videoPreview} controls playsInline />
            {videoDuration ? <span className="up-clip__dur">{videoDuration}</span> : null}
            <button type="button" onClick={onPickVideo} className="up-clip__swap">
              <Upload size={13} strokeWidth={2} aria-hidden />
              Swap
            </button>
          </div>
          <div className="up-clip__meta">
            <span>{videoDuration || "—"} runtime</span>
            <span>{fileSize(videoFile.size)} · ready</span>
          </div>
          {phase === "uploading" && progress != null ? (
            <div className="up-uploadbar" aria-label={`Upload ${progress}%`}>
              <i style={{ transform: `scaleX(${progress / 100})` }} />
            </div>
          ) : null}
          <CoverSection coverPreview={coverPreview} onPickCover={onPickCover} />
        </>
      ) : (
        <div
          role="button"
          tabIndex={0}
          aria-label="Choose your video – or drag and drop a video file"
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
          <span className="up-dropzone__icon" aria-hidden>
            <Upload size={24} strokeWidth={1.75} />
          </span>
          <span className="up-dropzone__title">Choose your video</span>
          <span className="up-dropzone__sub">MP4, MOV or WebM · up to 2 GB · drag a file here</span>
        </div>
      )}
    </section>
  );
}
