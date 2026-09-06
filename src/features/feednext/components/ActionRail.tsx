"use client";

import { useState } from "react";
import { Bookmark, Flag, Heart, MessageCircle, Share2 } from "lucide-react";
import { formatCount } from "@/utils/format";
import type { VideoInteractionState } from "../interactions";
import { ReportButton } from "@/components/ReportButton";

type ActionRailProps = {
  state: VideoInteractionState;
  onLike: () => void;
  onOpenComments: () => void;
  onSave: () => void;
  onShare: () => void;
  onReport: () => void;
  style?: React.CSSProperties;
};

export function ActionRail({ state, onLike, onOpenComments, onSave, onShare, onReport, style }: ActionRailProps) {
  const [likePop, setLikePop] = useState(0);
  const [savePop, setSavePop] = useState(0);
  const iconSize = 24;
  const stroke = 2;

  return (
    <div className="fn-rail" style={style}>
      <button
        type="button"
        className="fn-rail-btn"
        onClick={() => {
          if (!state.liked) setLikePop(Date.now());
          onLike();
        }}
        aria-pressed={state.liked}
        aria-label={state.liked ? "Unlike" : "Like"}
      >
        <span key={likePop} className={state.liked ? "fn-rail-icon liked pop" : "fn-rail-icon"}>
          <Heart size={iconSize} strokeWidth={stroke} fill={state.liked ? "currentColor" : "none"} />
        </span>
        <span className="fn-rail-count">{formatCount(state.likeCount)}</span>
      </button>
      <button type="button" className="fn-rail-btn" onClick={onOpenComments} aria-label="Comments">
        <span className="fn-rail-icon">
          <MessageCircle size={iconSize} strokeWidth={stroke} />
        </span>
        <span className="fn-rail-count">{formatCount(state.commentCount)}</span>
      </button>
      <button
        type="button"
        className="fn-rail-btn"
        onClick={() => {
          if (!state.saved) setSavePop(Date.now());
          onSave();
        }}
        aria-pressed={state.saved}
        aria-label={state.saved ? "Remove from saved" : "Save"}
      >
        <span key={savePop} className={state.saved ? "fn-rail-icon saved pop" : "fn-rail-icon"}>
          <Bookmark size={iconSize} strokeWidth={stroke} fill={state.saved ? "currentColor" : "none"} />
        </span>
        <span className="fn-rail-count">{formatCount(state.saveCount)}</span>
      </button>
      <button type="button" className="fn-rail-btn" onClick={onShare} aria-label="Share">
        <span className="fn-rail-icon">
          <Share2 size={iconSize} strokeWidth={stroke} />
        </span>
        <span className="fn-rail-count">Share</span>
      </button>
      <button type="button" className="fn-rail-btn" onClick={onReport} aria-label="Report video">
        <span className="fn-rail-icon">
          <Flag size={iconSize} strokeWidth={stroke} />
        </span>
        <span className="fn-rail-count">Report</span>
      </button>
    </div>
  );
}
