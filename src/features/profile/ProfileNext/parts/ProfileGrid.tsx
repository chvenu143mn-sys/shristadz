"use client";
import { Heart } from "lucide-react";
import { DiscoveryPath } from "@/components/illustrations/DiscoveryPath";
import { OptimizedImage } from "@/components/ui/OptimizedImage";
import { formatCount } from "@/utils/format";

type ProfileGridProps = {
  activeVideos: any[];
  tab: "posts" | "liked" | "saved";
  onOpenVideo: (id: string) => void;
};

export function ProfileGrid({ activeVideos, tab, onOpenVideo }: ProfileGridProps) {
  if (activeVideos.length > 0) {
    return (
      <div className="pf-grid">
        {activeVideos.map((v: any) => (
          <button key={v.id} type="button" className="pf-card" aria-label="Open video" onClick={() => onOpenVideo(v.id)}>
            <OptimizedImage
              src={v.posterUrl || v.thumbnailUrl}
              alt=""
              width={240}
              height={320}
              className="h-full w-full object-cover"
            />
            {typeof v.likes === "number" && v.likes > 0 && (
              <span className="pf-cardScrim">
                <Heart size={10} strokeWidth={2} fill="currentColor" style={{ color: "#fff" }} />
                {formatCount(v.likes)}
              </span>
            )}
          </button>
        ))}
      </div>
    );
  }
  return (
    <div className="pf-empty">
      <DiscoveryPath size={96} variant="profile" animate={false} />
      <p className="pf-emptyTitle">Nothing here yet</p>
      <p className="pf-emptySub">
        {tab === "posts"
          ? "Videos you post will show up here."
          : tab === "liked"
            ? "Videos you like will show up here."
            : "Videos you save will show up here."}
      </p>
    </div>
  );
}
