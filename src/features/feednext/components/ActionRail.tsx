"use client";

import { useState } from "react";
import { Bookmark, Flag, Heart, MessageCircle, Share2, Volume2, VolumeX } from "lucide-react";
import { formatCount } from "@/utils/format";
import type { VideoInteractionState } from "../interactions";
import { ReportButton } from "@/components/ReportButton";

type ActionRailProps = {
  state: VideoInteractionState;
  soundOn: boolean;
  onToggleSound: () => void;
  onLike: () => void;
  onOpenComments: () => void;
  onSave: () => void;
  onShare: () => void;
  onReport: () => void;
  style?: React.CSSProperties;
};

export function ActionRail({ state, soundOn, onToggleSound, onLike, onOpenComments, onSave, onShare, onReport, style }: ActionRailProps) {
  const [likePop, setLikePop] = useState(0);
  const [savePop, setSavePop] = useState(0);
  const iconSize = 26;
  const stroke = 1.8;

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
        aria-label={state.liked ? `Unlike, ${formatCount(state.likeCount)} likes` : `Like, ${formatCount(state.likeCount)} likes`}
      >
        <span key={likePop} className={state.liked ? "fn-rail-icon liked pop" : "fn-rail-icon"}>
          <Heart size={iconSize} strokeWidth={stroke} fill={state.liked ? "currentColor" : "none"} />
        </span>
        <span className="fn-rail-count" aria-live="polite">{formatCount(state.likeCount)}</span>
      </button>
      <button type="button" className="fn-rail-btn" onClick={onOpenComments} aria-label={`Comments, ${formatCount(state.commentCount)}`}>
        <span className="fn-rail-icon">
          <MessageCircle size={iconSize} strokeWidth={stroke} />
        </span>
        <span className="fn-rail-count" aria-live="polite">{formatCount(state.commentCount)}</span>
      </button>
      <button
        type="button"
        className="fn-rail-btn"
        onClick={() => {
          if (!state.saved) setSavePop(Date.now());
          onSave();
        }}
        aria-pressed={state.saved}
        aria-label={state.saved ? `Remove from saved, ${formatCount(state.saveCount)} saves` : `Save, ${formatCount(state.saveCount)} saves`}
      >
        <span key={savePop} className={state.saved ? "fn-rail-icon saved pop" : "fn-rail-icon"}>
          <Bookmark size={iconSize} strokeWidth={stroke} fill={state.saved ? "currentColor" : "none"} />
        </span>
        <span className="fn-rail-count" aria-live="polite">{formatCount(state.saveCount)}</span>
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
      <button
        type="button"
        className="fn-rail-btn fn-rail-btn--sound"
        onClick={onToggleSound}
        aria-pressed={soundOn}
        aria-label={soundOn ? "Mute sound" : "Unmute sound"}
      >
        <span className="fn-rail-icon">
          {soundOn ? <Volume2 size={iconSize} strokeWidth={stroke} /> : <VolumeX size={iconSize} strokeWidth={stroke} />}
        </span>
        <span className="fn-rail-count">Sound</span>
      </button>
    </div>
  );
}
