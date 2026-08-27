"use client";

import type { FeedVideo } from "@/features/feed/FeedDataSource";
import { FEED_CONSTANTS, type FeedGeometry } from "../geometry";
import type { CreatorInteractionState, VideoInteractionState } from "../interactions";
import { VideoSurface } from "./VideoSurface";
import { CreatorBlock } from "./CreatorBlock";
import { ActionRail } from "./ActionRail";
import { ProductDock } from "./ProductDock";

type VideoSlideProps = {
  video: FeedVideo;
  index: number;
  active: boolean;
  geometry: FeedGeometry;
  soundOn: boolean;
  viewerId: string | null;
  videoState: VideoInteractionState;
  creatorState: CreatorInteractionState;
  onLike: () => void;
  onSave: () => void;
  onShare: () => void;
  onToggleFollow: () => void;
  onOpenComments: () => void;
  onOpenProduct: () => void;
  onAutoplayBlocked: () => void;
};

export function VideoSlide({
  video,
  index,
  active,
  geometry,
  soundOn,
  viewerId,
  videoState,
  creatorState,
  onLike,
  onSave,
  onShare,
  onToggleFollow,
  onOpenComments,
  onOpenProduct,
  onAutoplayBlocked,
}: VideoSlideProps) {
  const c = FEED_CONSTANTS;
  const hasProduct = video.products.length > 0;
  const railWidth = 56;
  const contentRight = railWidth + c.railRightInset + 12;

  return (
    <section className="fn-slide" data-index={index} aria-label={video.title || "Video"}>
      <VideoSurface
        videoId={video.id}
        src={video.videoUrl}
        poster={video.thumbnailUrl}
        active={active}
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
          right: contentRight,
          bottom: geometry.height - geometry.contentBlockMaxBottom,
        }}
      />
      <ActionRail
        state={videoState}
        onLike={onLike}
        onOpenComments={onOpenComments}
        onSave={onSave}
        onShare={onShare}
        style={{
          right: c.railRightInset,
          top: geometry.railAvailableTop,
          bottom: geometry.height - geometry.railAvailableBottom,
        }}
      />
      {hasProduct && geometry.dockTop !== null && (
        <ProductDock
          video={video}
          onOpen={onOpenProduct}
          style={{
            left: c.dockOuterInset,
            right: c.dockOuterInset,
            top: geometry.dockTop,
            height: c.dockHeight,
          }}
        />
      )}
    </section>
  );
}
