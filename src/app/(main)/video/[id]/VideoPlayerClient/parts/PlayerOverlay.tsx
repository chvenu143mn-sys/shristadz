"use client";

import { ChevronDown } from "lucide-react";
import type { VideoPost } from "@/types";

type PlayerOverlayProps = {
  post: VideoPost;
  onBack: () => void;
};

export function PlayerOverlay({ post, onBack }: PlayerOverlayProps) {
  return (
    <>
      <span className="vp-scrim-top" aria-hidden />
      <span className="vp-scrim-bottom" aria-hidden />

      <div className="vp-topbar">
        <button type="button" onClick={onBack} className="vp-iconbtn" aria-label="Back">
          <ChevronDown size={22} strokeWidth={1.75} />
        </button>
        {post.category && <span className="vp-pill">#{post.category}</span>}
      </div>
    </>
  );
}
