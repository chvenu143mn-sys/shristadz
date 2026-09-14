"use client";

import { useEffect, type RefObject } from "react";
import type { FeedVideo } from "@/features/feed/FeedDataSource";
import type { FeedGeometry } from "../../geometry";
import type { FeedAuthState, FeedInteractions } from "../../interactions";
import { VideoSlide } from "../../components/VideoSlide";
import { EndCard } from "../../components/EndCard";

type FeedSnapProps = {
  videos: FeedVideo[];
  liveIndex: number;
  geomWithProduct: FeedGeometry;
  geomNoProduct: FeedGeometry;
  soundOn: boolean;
  viewerId: string | null;
  interactions: FeedInteractions;
  authState: FeedAuthState;
  showEndCard: boolean;
  sheetOpen: boolean;
  snapRef: RefObject<HTMLDivElement | null>;
  onOpenComments: (videoId: string) => void;
  onOpenProduct: (videoId: string, productId?: string) => void;
  onShareVideo: (video: FeedVideo) => void;
  onReportVideo: (video: FeedVideo) => void;
  onToggleSound: () => void;
  onWatchAgain: () => void;
  onAutoplayBlocked: () => void;
};

export function FeedSnap({
  videos,
  liveIndex,
  geomWithProduct,
  geomNoProduct,
  soundOn,
  viewerId,
  interactions,
  authState,
  showEndCard,
  sheetOpen,
  snapRef,
  onOpenComments,
  onOpenProduct,
  onShareVideo,
  onReportVideo,
  onToggleSound,
  onWatchAgain,
  onAutoplayBlocked,
}: FeedSnapProps) {
  useEffect(() => {
    const next = videos[liveIndex + 1];
    const after = videos[liveIndex + 2];
    if (next?.thumbnailUrl) {
      const img = new Image();
      img.src = next.thumbnailUrl;
    }
    if (after?.thumbnailUrl) {
      const img = new Image();
      img.src = after.thumbnailUrl;
    }
  }, [liveIndex, videos]);

  return (
    <div className="fn-snap" ref={snapRef} inert={sheetOpen ? true : undefined}>
      {videos.map((video, index) => (
        <VideoSlide
          key={video.id}
          video={video}
          index={index}
          active={index === liveIndex}
          shouldMountVideo={Math.abs(index - liveIndex) <= 1}
          geometry={video.products.length > 0 ? geomWithProduct : geomNoProduct}
          soundOn={soundOn}
          viewerId={viewerId}
          videoState={interactions.getVideoState(video)}
          creatorState={interactions.getCreatorState(video)}
          authState={authState}
          onLike={() => interactions.toggleLike(video)}
          onSave={() => interactions.toggleSave(video)}
          onShare={() => onShareVideo(video)}
          onToggleSound={onToggleSound}
          onToggleFollow={() => interactions.toggleFollow(video)}
          onOpenComments={() => onOpenComments(video.id)}
          onOpenProduct={(productId) => onOpenProduct(video.id, productId)}
          onReport={() => onReportVideo(video)}
          onAutoplayBlocked={onAutoplayBlocked}
        />
      ))}
      {showEndCard && (
        <section className="fn-slide" data-index={videos.length} aria-label="End of feed">
          <EndCard onRefresh={onWatchAgain} />
        </section>
      )}
    </div>
  );
}
