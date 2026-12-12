"use client";

import type { CSSProperties } from "react";
import { Pause, Play } from "lucide-react";
import { PlayerControls } from "./PlayerControls";

type PlayerOverlayProps = {
  isPlaying: boolean;
  isMuted: boolean;
  now: number;
  duration: number;
  onTogglePlay: () => void;
  onToggleMute: () => void;
  onSeek: (value: number) => void;
};

function clock(seconds: number): string {
  if (!Number.isFinite(seconds) || seconds <= 0) return "0:00";
  const m = Math.floor(seconds / 60);
  const s = Math.floor(seconds % 60);
  return `${m}:${String(s).padStart(2, "0")}`;
}

export function PlayerOverlay({
  isPlaying,
  isMuted,
  now,
  duration,
  onTogglePlay,
  onToggleMute,
  onSeek,
}: PlayerOverlayProps) {
  const pct = duration > 0 ? Math.min(100, Math.max(0, (now / duration) * 100)) : 0;
  const seekStyle = { "--p": `${Math.round(pct)}%` } as CSSProperties;

  return (
    <>
      <button
        type="button"
        className="vp-hit"
        onClick={onTogglePlay}
        aria-label={isPlaying ? "Pause video" : "Play video"}
      />

      <span className="vp-scrim" aria-hidden />

      <button
        type="button"
        className={`vp-play${isPlaying ? " is-hidden" : ""}`}
        onClick={onTogglePlay}
        aria-label={isPlaying ? "Pause video" : "Play video"}
        tabIndex={isPlaying ? -1 : 0}
      >
        {isPlaying ? <Pause aria-hidden /> : <Play aria-hidden />}
      </button>

      <PlayerControls isMuted={isMuted} onToggleMute={onToggleMute} />

      <span className="vp-dur" aria-hidden>
        {clock(now)} / {clock(duration)}
      </span>

      <div className="vp-scrub">
        <input
          type="range"
          min={0}
          max={duration || 1}
          step={0.1}
          value={now}
          aria-label="Seek"
          style={seekStyle}
          onChange={(e) => onSeek(Number(e.target.value))}
        />
      </div>
    </>
  );
}
