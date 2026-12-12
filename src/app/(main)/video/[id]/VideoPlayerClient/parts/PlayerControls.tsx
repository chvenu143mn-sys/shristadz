"use client";

import { Volume2, VolumeX } from "lucide-react";

type PlayerControlsProps = {
  isMuted: boolean;
  onToggleMute: () => void;
};

export function PlayerControls({ isMuted, onToggleMute }: PlayerControlsProps) {
  return (
    <button
      type="button"
      onClick={onToggleMute}
      className={`vp-mute${isMuted ? "" : " is-on"}`}
      aria-pressed={!isMuted}
      aria-label={isMuted ? "Turn sound on" : "Mute video"}
    >
      {isMuted ? <VolumeX aria-hidden /> : <Volume2 aria-hidden />}
      {isMuted ? "Muted" : "Sound on"}
    </button>
  );
}
