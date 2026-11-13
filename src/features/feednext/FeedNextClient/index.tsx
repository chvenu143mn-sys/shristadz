"use client";

import { useCallback, useEffect, useRef, useState, useSyncExternalStore } from "react";
import { FeedProvider } from "@/providers/feed-context";
import { getPlayback, subscribePlayback } from "../preload/playback-state";
import type { FeedTab } from "@/features/feed/FeedController";
import type { FeedVideo } from "@/types/feed";
import { FeedEmptyState, FeedErrorState, FeedLoadingState } from "../components/FeedStates";
import { useFeedRuntime } from "./hooks/useFeedRuntime";
import { FeedSnap } from "./parts/FeedSnap";
import { FeedChrome } from "./parts/FeedChrome";
import { FeedSheets } from "./parts/FeedSheets";
import { FeedDesktopSide } from "../components/FeedDesktopSide";
import { SideNav } from "@/components/navigation/BottomNav";
import type { FeedIntent } from "../interactions";
import type { SheetState } from "./types";
import { ShareSheet } from "@/components/ShareSheet";
import dynamic from "next/dynamic";
import { videoShareUrl } from "@/lib/share";
import { buildShareContext } from "@/lib/shareCopy";
import { formatPrice } from "@/utils/format";
import { destinationDomain } from "@/lib/product-url";
import { trackEvent } from "@/services/analytics";

export type { SheetState };

type FeedContentProps = {
  initialVideos: FeedVideo[];
  initialCursor?: string;
  viewerId: string | null;
  targetVideoId?: string;
  initialTab: FeedTab;
  productIntent?: string;
  /** Canonical creator capability (flow state). Gates the upload affordance. */
  canUpload: boolean;
};

/**
 * ReportSheet is only ever opened by an explicit user action (long-press /
 * overflow menu), so its module is split off the initial feed bundle and
 * fetched on first open instead of at boot.
 */
const ReportSheet = dynamic(() =>
  import("@/components/ReportSheet").then((m) => ({ default: m.ReportSheet })),
  { ssr: false }
);

function FeedContent({
  initialVideos,
  initialCursor,
  viewerId,
  targetVideoId,
  initialTab,
  productIntent,
  canUpload,
}: FeedContentProps) {
  const runtime = useFeedRuntime({
    initialVideos,
    initialCursor,
    viewerId,
    targetVideoId,
    initialTab,
    productIntent,
    onRequireAuth: useCallback(
      (intent: FeedIntent, videoId?: string) => setSheet({ kind: "auth", intent, videoId }),
      []
    ),
  });
  const {
    videos,
    isLoading,
    isPaginating,
    error,
    retry,
    mergedVideos,
    liveIndex,
    soundOn,
    snapRef,
    interactions,
    geomWithProduct,
    geomNoProduct,
    chromeGeom,
    showEndCard,
    stage,
    authState,
    userId,
    handleTabChange,
    toggleSound,
    scrollToIndex,
    handleAutoplayBlocked,
    handleWatchAgain,
    newCount,
    refreshForNew,
  } = runtime;

  const [sheet, setSheet] = useState<SheetState>(null);
  const [shareVideo, setShareVideo] = useState<FeedVideo | null>(null);
  const feedPlaying = useSyncExternalStore<boolean>(subscribePlayback, getPlayback, () => false);

  useEffect(() => {
    if (!sheet) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") setSheet(null);
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [sheet]);

  const interactionsRef = useRef(interactions);
  useEffect(() => {
    interactionsRef.current = interactions;
  });

  useEffect(() => {
    if (sheet || shareVideo) return;
    const onKey = (e: KeyboardEvent) => {
      const target = e.target as HTMLElement | null;
      if (
        e.metaKey ||
        e.ctrlKey ||
        e.altKey ||
        e.isComposing ||
        (target &&
          (target.tagName === "INPUT" ||
            target.tagName === "TEXTAREA" ||
            target.tagName === "SELECT" ||
            target.isContentEditable))
      ) {
        return;
      }
      const last = videos.length - 1;
      switch (e.key) {
        case "ArrowDown":
        case "j":
        case "J":
          e.preventDefault();
          scrollToIndex(Math.min(liveIndex + 1, Math.max(last, 0)));
          break;
        case "ArrowUp":
        case "k":
        case "K":
          e.preventDefault();
          scrollToIndex(Math.max(liveIndex - 1, 0));
          break;
        case "m":
        case "M":
          toggleSound();
          break;
        case "l":
        case "L": {
          const current = videos[liveIndex];
          if (current) interactionsRef.current.toggleLike(current);
          break;
        }
        case " ": {
          e.preventDefault();
          const root = stage.stageRef.current;
          const vids = root ? Array.from(root.querySelectorAll("video")) : [];
          let best: HTMLVideoElement | null = null;
          let bestArea = 0;
          for (const v of vids) {
            const r = v.getBoundingClientRect();
            const visH = Math.max(0, Math.min(r.bottom, window.innerHeight) - Math.max(r.top, 0));
            const area = visH * r.width;
            if (area > bestArea) {
              bestArea = area;
              best = v;
            }
          }
          if (best) {
            if (best.paused) void best.play().catch(() => {});
            else best.pause();
          }
          break;
        }
        default:
          break;
      }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [sheet, shareVideo, videos, liveIndex, scrollToIndex, toggleSound, stage.stageRef]);

  const closeSheet = useCallback(() => setSheet(null), []);
  const closeShare = useCallback(() => setShareVideo(null), []);

  const sheetVideo =
    sheet && sheet.kind !== "auth" ? videos.find((v) => v.id === sheet.videoId) : undefined;
  const shareCtx = shareVideo ? buildShareContext(shareVideo, videoShareUrl(shareVideo.id)) : null;
  const shareProduct = shareVideo?.products[0];
  const sharePrice = shareProduct?.price ? formatPrice(shareProduct.price) : null;
  const shareStore = shareProduct ? (shareProduct.storeName ?? destinationDomain(shareProduct.url) ?? null) : null;

  return (
    <div className="fn-root" role="main" id="main" tabIndex={-1}>
      <SideNav />
      <div className="fn-stage" ref={stage.stageRef}>
        {error ? (
          <FeedErrorState message={error} onRetry={retry} />
        ) : isLoading ? (
          <FeedLoadingState poster={mergedVideos[0]?.thumbnailUrl} />
        ) : videos.length === 0 ? (
          <FeedEmptyState tab={initialTab} canUpload={canUpload} />
        ) : (
          <>
            <FeedSnap
            videos={videos}
            liveIndex={liveIndex}
            geomWithProduct={geomWithProduct}
            geomNoProduct={geomNoProduct}
            soundOn={soundOn}
            viewerId={userId ?? viewerId}
            interactions={interactions}
            authState={authState}
            showEndCard={showEndCard}
            sheetOpen={!!sheet || !!shareVideo}
            isPlaying={feedPlaying}
            snapRef={snapRef}
            onOpenComments={(videoId) => setSheet({ kind: "comments", videoId })}
            onOpenProduct={(videoId, productId) => {
              trackEvent({ name: "product_tap", properties: { videoId, productId, source: "dock" } });
              setSheet({ kind: "product", videoId, productId });
            }}
            onShareVideo={(video) => setShareVideo(video)}
            onToggleSound={toggleSound}
            onReportVideo={(video) => {
              if (authState === "AUTHENTICATED") {
                setSheet({ kind: "report", videoId: video.id });
              } else {
                setSheet({ kind: "auth", intent: "report", videoId: video.id });
              }
            }}
            onWatchAgain={handleWatchAgain}
            onAutoplayBlocked={handleAutoplayBlocked}
          />
            {isPaginating && (
              <div className="fn-page-sentinel" aria-live="polite" aria-label="Loading more videos">
                <span className="fn-spinner" aria-hidden />
              </div>
            )}
          </>
        )}
        <FeedChrome
          tab={initialTab}
          onTabChange={handleTabChange}
          chromeGeom={chromeGeom}
        />
        {newCount > 0 && !sheet && !shareVideo && videos.length > 0 && (
          <button type="button" className="fn-fresh-pill" onClick={() => void refreshForNew()} aria-live="polite">
            <span className="fn-fresh-dot" aria-hidden />
            {newCount > 9 ? "9+ new videos" : newCount === 1 ? "1 new video" : `${newCount} new videos`}
          </button>
        )}
        <FeedSheets
          sheet={sheet}
          sheetVideo={sheetVideo}
          authState={authState}
          interactions={interactions}
          onClose={closeSheet}
          onRequireAuthForComments={(videoId) => setSheet({ kind: "auth", intent: "comment", videoId })}
        />
        <ReportSheet
          videoId={sheet?.kind === "report" ? sheet.videoId : null}
          onOpenChange={(o) => !o && closeSheet()}
        />
        {shareCtx && shareVideo && (
          <ShareSheet
            open={!!shareVideo}
            onOpenChange={(o) => !o && closeShare()}
            title={shareCtx.title}
            url={shareCtx.url}
            context={shareCtx.context}
            creatorHandle={shareVideo.creator.username}
            creatorName={shareCtx.creatorName}
            thumbnailUrl={shareCtx.image}
            productTitle={shareCtx.productTitle ?? null}
            productImage={shareProduct?.realImageUrl || shareProduct?.imageUrl || null}
            price={sharePrice}
            mrp={shareCtx.mrp ?? null}
            discount={shareCtx.discount ?? null}
            coupon={shareCtx.coupon ?? null}
            store={shareStore}
            videoId={shareVideo.id}
            playbackUrl={shareVideo.videoUrl}
            onReport={() => {
              closeShare();
              setSheet({ kind: "report", videoId: shareVideo.id });
            }}
          />
        )}
      </div>
      <FeedDesktopSide
        video={videos.length > 0 ? videos[liveIndex] : undefined}
        onOpenProduct={(productId) => {
          const live = videos[liveIndex];
          if (!live) return;
          trackEvent({ name: "product_tap", properties: { videoId: live.id, productId: productId ?? null, source: "rail" } });
          setSheet({ kind: "product", videoId: live.id, productId });
        }}
      />
    </div>
  );
}

export function FeedNextClient(props: FeedContentProps) {
  return (
    <FeedProvider initialUserId={props.viewerId}>
      <FeedContent key={props.initialTab} {...props} />
    </FeedProvider>
  );
}
