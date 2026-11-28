"use client";

import { memo } from "react";
import type { FeedVideo } from "@/types/feed";
import type { FeedGeometry } from "../geometry";
import type { CreatorInteractionState, FeedAuthState, VideoInteractionState } from "../interactions";
import { VideoSurface } from "./VideoSurface";
import { CreatorBlock } from "./CreatorBlock";
import { ActionRail } from "./ActionRail";
import { ProductDock } from "./ProductDock";

export type VideoSlideProps = {
  video: FeedVideo;
  index: number;
  active: boolean;
  shouldMountVideo: boolean;
  preheat?: boolean;
  geometry: FeedGeometry;
  soundOn: boolean;
  viewerId: string | null;
  videoState: VideoInteractionState;
  creatorState: CreatorInteractionState;
  authState: FeedAuthState;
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

export function VideoSlideView({
  video,
  index,
  active,
  shouldMountVideo,
  preheat,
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
  // on tablet/desktop the dock is suppressed (geometry.dockBottom === null)  - 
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
        fastStartUrl={video.fastStartUrl ?? null}
        fastStartFallbackUrl={video.fastStartFallbackUrl ?? null}
        poster={video.thumbnailUrl}
        captionSrc={video.captionTrackUrl ?? null}
        label={video.title || video.description || null}
        active={active}
        shouldMount={shouldMountVideo}
        preheat={preheat}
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
          active={active}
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

export function areSlidePropsEqual(prev: VideoSlideProps, next: VideoSlideProps) {  // Function props are intentionally NOT compared: they close over stable
  // callbacks (useState setters, useCallback fns) plus `video` / `authState`,
  // both compared below  -  so behavior is identical when this returns true.
  // `authState` is compared explicitly because the report action reads it.
  return (
    prev.video === next.video &&
    prev.index === next.index &&
    prev.active === next.active &&
    prev.shouldMountVideo === next.shouldMountVideo &&
    prev.preheat === next.preheat &&
    prev.geometry === next.geometry &&
    prev.soundOn === next.soundOn &&
    prev.viewerId === next.viewerId &&
    prev.authState === next.authState &&
    prev.videoState.liked === next.videoState.liked &&
    prev.videoState.likeCount === next.videoState.likeCount &&
    prev.videoState.saved === next.videoState.saved &&
    prev.videoState.saveCount === next.videoState.saveCount &&
    prev.videoState.commentCount === next.videoState.commentCount &&
    prev.creatorState.following === next.creatorState.following &&
    prev.creatorState.followerCount === next.creatorState.followerCount
  );
}

export const VideoSlide = memo(VideoSlideView, areSlidePropsEqual);
