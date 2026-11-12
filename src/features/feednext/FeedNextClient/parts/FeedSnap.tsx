"use client";

import { useEffect, useRef, useSyncExternalStore, type RefObject } from "react";
import type { FeedVideo } from "@/types/feed";
import type { FeedGeometry } from "../../geometry";
import type { FeedAuthState, FeedInteractions } from "../../interactions";
import { createThrottled } from "@/lib/throttle";
import { trackEvent } from "@/services/analytics";
import { VideoSlide } from "../../components/VideoSlide";
import { EndCard } from "../../components/EndCard";
import { OptimizedImage } from "@/lib/ui/OptimizedImage";
import { shouldPreloadNext } from "../../preload/PreloadPolicy";
import { useNetworkQuality } from "../../preload/useNetworkQuality";
import { getForwardBuffer, subscribeForwardBuffer } from "../../preload/playback-state";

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
  /** Real playback state of the active slide (sing from the shared playback
   *  store). A paused feed must not preheat the next video. */
  isPlaying?: boolean;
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
  isPlaying = true,
  snapRef,
  onOpenComments,
  onOpenProduct,
  onShareVideo,
  onReportVideo,
  onToggleSound,
  onWatchAgain,
  onAutoplayBlocked,
}: FeedSnapProps) {
  const { dataSaver, network } = useNetworkQuality();
  const sufficientlyBuffered = useSyncExternalStore<boolean>(subscribeForwardBuffer, getForwardBuffer, () => false);
  const preloadNext = shouldPreloadNext({
    hasNext: videos.length > liveIndex + 1,
    isPlaying,
    sufficientlyBuffered,
    dataSaver,
    network,
  });

  const scrollReporter = useRef(
    createThrottled((direction: number) => {
      trackEvent({ name: "feed_scroll", properties: { direction } });
    }, 1000)
  );

  useEffect(() => {
    const root = snapRef.current;
    if (!root) return;
    let last = 0;
    const onScroll = () => {
      const top = root.scrollTop;
      const direction = top > last ? 1 : top < last ? -1 : 0;
      last = top;
      if (direction !== 0) scrollReporter.current(direction);
    };
    root.addEventListener("scroll", onScroll, { passive: true });
    return () => {
      root.removeEventListener("scroll", onScroll);
      scrollReporter.current.cancel();
    };
  }, [snapRef]);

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
        <div key={video.id} className="fn-slide" data-index={index}>
          {Math.abs(index - liveIndex) <= 2 ? (
            <VideoSlide
              video={video}
              index={index}
              active={index === liveIndex}
              shouldMountVideo={Math.abs(index - liveIndex) <= 1}
              preheat={index === liveIndex + 1 && preloadNext}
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
          ) : (
            <>
              {video.thumbnailUrl && (
                <div
                  className="fn-video-backdrop"
                  style={{ backgroundImage: `url("${video.thumbnailUrl}")` }}
                  aria-hidden
                />
              )}
              {video.thumbnailUrl ? (
                // These slides are >=3 snap positions from the live one, so they
                // are never in the viewport: defer the poster fetch and the
                // decode. Pre-load they already paint .fn-video's own background,
                // so the first visible frame is unchanged.
                <OptimizedImage
                  src={video.thumbnailUrl}
                  alt=""
                  className="fn-video"
                  aria-hidden
                />
              ) : (
                <div className="fn-video" style={{ background: "var(--fn-surface-2)" }} aria-hidden />
              )}
              <div className="fn-scrim-top" aria-hidden />
              <div className="fn-scrim-bottom" aria-hidden />
            </>
          )}
        </div>
      ))}
      {showEndCard && (
        <section className="fn-slide" data-index={videos.length} aria-label="End of feed">
          <EndCard onRefresh={onWatchAgain} />
        </section>
      )}
    </div>
  );
}
