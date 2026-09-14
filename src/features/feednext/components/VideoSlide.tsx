"use client";

import type { FeedVideo } from "@/features/feed/FeedDataSource";
import type { FeedGeometry } from "../geometry";
import type { CreatorInteractionState, VideoInteractionState } from "../interactions";
import { VideoSurface } from "./VideoSurface";
import { CreatorBlock } from "./CreatorBlock";
import { ActionRail } from "./ActionRail";
import { ProductDock } from "./ProductDock";

type VideoSlideProps = {
  video: FeedVideo;
  index: number;
  active: boolean;
  shouldMountVideo: boolean;
  geometry: FeedGeometry;
  soundOn: boolean;
  viewerId: string | null;
  videoState: VideoInteractionState;
  creatorState: CreatorInteractionState;
  onLike: () => void;
  onSave: () => void;
  onShare: () => void;
  onToggleSound: () => void;
  onToggleFollow: () => void;
  onOpenComments: () => void;
  onOpenProduct: (productId?: string) => void;
  onReport: () => void;
  onAutoplayBlocked: () => void;
};

export function VideoSlide({
  video,
  index,
  active,
  shouldMountVideo,
  geometry,
  soundOn,
  viewerId,
  videoState,
  creatorState,
  onLike,
  onSave,
  onShare,
  onToggleSound,
  onToggleFollow,
  onOpenComments,
  onOpenProduct,
  onReport,
  onAutoplayBlocked,
}: VideoSlideProps) {
  const c = geometry.spacing;
  // on tablet/desktop the dock is suppressed (geometry.dockBottom === null) —
  // products live in the side rail; treat as no-product for creator layout
  const hasProduct = video.products.length > 0 && geometry.dockBottom !== null;

  return (
    <section className="fn-slide" data-index={index} aria-label={video.title || "Video"}>
      {video.thumbnailUrl && (
        <div
          className="fn-video-backdrop"
          style={{ backgroundImage: `url("${video.thumbnailUrl}")` }}
          aria-hidden
        />
      )}
      <VideoSurface
        videoId={video.id}
        src={video.videoUrl}
        poster={video.thumbnailUrl}
        captionSrc={video.captionTrackUrl ?? null}
        active={active}
        shouldMount={shouldMountVideo}
        soundOn={soundOn}
        onAutoplayBlocked={onAutoplayBlocked}
      />
      <div className="fn-scrim-top" aria-hidden />
      <div className="fn-scrim-bottom" aria-hidden />
      <CreatorBlock
        video={video}
        creatorState={creatorState}
        viewerId={viewerId}
        followIsPrimary={!hasProduct}
        onToggleFollow={onToggleFollow}
        style={{
          left: c.textOuterInset,
          right: geometry.contentRightInset,
          bottom: geometry.height - geometry.contentBlockMaxBottom,
        }}
      />
      <ActionRail
        state={videoState}
        soundOn={soundOn}
        onToggleSound={onToggleSound}
        onLike={onLike}
        onOpenComments={onOpenComments}
        onSave={onSave}
        onShare={onShare}
        onReport={onReport}
        style={{
          right: c.railRightInset,
          top: geometry.railAvailableTop,
          bottom: geometry.height - geometry.railAvailableBottom,
        }}
      />
      {hasProduct && geometry.dockBottom !== null && (
        <ProductDock
          video={video}
          onOpen={(productId) => onOpenProduct(productId)}
          style={{
            left: c.dockOuterInset,
            right: c.dockOuterInset,
            bottom: geometry.height - geometry.dockBottom,
          }}
        />
      )}
    </section>
  );
}
