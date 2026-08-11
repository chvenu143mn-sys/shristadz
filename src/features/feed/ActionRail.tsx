"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { Heart, MessageCircle, Bookmark, Share2 } from "lucide-react";
import { cn } from "@/utils/cn";
import { formatCount } from "@/utils/format";
import { useFeedAuth } from "@/providers/feed-context";

type ActionRailProps = {
  videoId: string;
  liked: boolean;
  saved: boolean;
  likeCount: number;
  saveCount: number;
  commentCount: number;
  shareCount: number;
};

export function ActionRail({
  videoId,
  liked,
  saved,
  likeCount,
  saveCount,
  commentCount,
  shareCount,
}: ActionRailProps) {
  const [localLiked, setLocalLiked] = useState(liked);
  const [localSaved, setLocalSaved] = useState(saved);
  const router = useRouter();
  const { authState } = useFeedAuth();

  const requireAuth = () => {
    if (authState !== "AUTHENTICATED") {
      router.push(`/login?redirect=${encodeURIComponent("/feed")}`);
      return false;
    }
    return true;
  };

  const handleLike = async () => {
    if (!requireAuth()) return;
    setLocalLiked((v) => !v);
    await fetch(`/api/videos/${videoId}/like`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ op: localLiked ? "remove" : "add" }),
    }).catch(() => setLocalLiked(liked)); // Revert on error
  };

  const handleSave = async () => {
    if (!requireAuth()) return;
    setLocalSaved((v) => !v);
    await fetch(`/api/videos/${videoId}/save`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ op: localSaved ? "remove" : "add" }),
    }).catch(() => setLocalSaved(saved)); // Revert on error
  };

  const handleComment = () => {
    if (requireAuth()) {
      // Phase 1: comment sheet opens on the video; navigate to the video's comment UI
      router.push(`/feed?comment=${videoId}`);
    }
  };

  const handleShare = () => {
    navigator.clipboard.writeText(window.location.href);
  };

  return (
    <div className="flex flex-col items-center gap-6">
      <ActionButton
        icon={<Heart size={26} strokeWidth={1.75} fill={localLiked ? "currentColor" : "none"} />}
        count={formatCount(localLiked ? likeCount + 1 : likeCount)}
        onClick={handleLike}
        activeColor="text-[#FE2C55]"
      />
      <ActionButton
        icon={<MessageCircle size={26} strokeWidth={1.75} fill="none" />}
        count={formatCount(commentCount)}
        onClick={handleComment}
      />
      <ActionButton
        icon={<Bookmark size={26} strokeWidth={1.75} fill={localSaved ? "currentColor" : "none"} />}
        count={formatCount(localSaved ? saveCount + 1 : saveCount)}
        onClick={handleSave}
        activeColor="text-white"
      />
      <ActionButton
        icon={<Share2 size={26} strokeWidth={1.75} />}
        count={formatCount(shareCount)}
        onClick={handleShare}
      />
    </div>
  );
}

function ActionButton({
  icon,
  count,
  onClick,
  activeColor,
}: {
  icon: React.ReactNode;
  count: string;
  onClick?: () => void;
  activeColor?: string;
}) {
  return (
    <button
      type="button"
      onClick={onClick}
      className="flex flex-col items-center gap-1.5 transition-transform duration-micro ease-calm active:scale-90"
    >
      <span
        className={cn(
          "flex h-11 w-11 items-center justify-center transition-colors duration-state ease-calm",
          activeColor ?? "text-white group-hover:text-white"
        )}
        style={{ filter: "drop-shadow(0 1px 3px rgba(0,0,0,0.5))" }}
      >
        {icon}
      </span>
      <span className="text-micro font-semibold text-white" style={{ textShadow: "0 1px 3px rgba(0,0,0,0.7)" }}>
        {count}
      </span>
    </button>
  );
}
