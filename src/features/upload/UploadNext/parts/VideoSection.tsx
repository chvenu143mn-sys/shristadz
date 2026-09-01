"use client";
import { Camera, Play, Video as VideoIcon, Compass, Upload, Search, Bell, User, Bookmark, GitCompare, Video } from "lucide-react";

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
          <div className="up-previewWrap" style={{ background: "#111318" }}>
            {coverPreview ? (
              // eslint-disable-next-line @next/next/no-img-element
              <img src={coverPreview} alt="" style={{ width: "100%", height: "100%", objectFit: "cover" }} />
            ) : (
              // eslint-disable-next-line jsx-a11y/media-has-caption
              <video src={videoPreview} muted playsInline loop autoPlay style={{ width: "100%", height: "100%", objectFit: "cover" }} />
            )}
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
          <div style={{width:60,height:60,borderRadius:12,display:'grid',placeItems:'center',background:'#111318',border:'1px solid rgba(255,255,255,.08)'}} aria-hidden><Upload size={27} strokeWidth={1.75} style={{color:'rgba(255,255,255,0.56)'}} /></div>
          <span className="up-dropzone-title">Choose your video</span>
          <span className="up-dropzone-sub">MP4 or MOV</span>
        </button>
      )}
    </section>
  );
}
