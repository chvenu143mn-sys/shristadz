"use client";

import { useCallback, useEffect, useState } from "react";
import { FeedProvider } from "@/providers/feed-context";
import type { FeedTab } from "@/features/feed/FeedController";
import type { FeedVideo } from "@/features/feed/FeedDataSource";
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
import { ReportSheet } from "@/features/feed/components/ReportSheet";
import { videoShareUrl } from "@/lib/share";
import { buildShareContext } from "@/lib/shareCopy";
import { formatPrice } from "@/utils/format";
import { destinationDomain } from "@/lib/product-url";

export type { SheetState };

type FeedContentProps = {
  initialVideos: FeedVideo[];
  initialCursor?: string;
  viewerId: string | null;
  targetVideoId?: string;
  initialTab: FeedTab;
  productIntent?: string;
};

function FeedContent({
  initialVideos,
  initialCursor,
  viewerId,
  targetVideoId,
  initialTab,
  productIntent,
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
    handleAutoplayBlocked,
    handleWatchAgain,
  } = runtime;

  const [sheet, setSheet] = useState<SheetState>(null);
  const [shareVideo, setShareVideo] = useState<FeedVideo | null>(null);

  useEffect(() => {
    if (!sheet) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") setSheet(null);
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [sheet]);

  const closeSheet = useCallback(() => setSheet(null), []);
  const closeShare = useCallback(() => setShareVideo(null), []);

  const sheetVideo =
    sheet && sheet.kind !== "auth" ? videos.find((v) => v.id === sheet.videoId) : undefined;
  const shareCtx = shareVideo ? buildShareContext(shareVideo, videoShareUrl(shareVideo.id)) : null;
  const shareProduct = shareVideo?.products[0];
  const sharePrice = shareProduct?.price ? formatPrice(shareProduct.price) : null;
  const shareStore = shareProduct ? (shareProduct.storeName ?? destinationDomain(shareProduct.url) ?? null) : null;

  return (
    <div className="fn-root">
      <SideNav />
      <div className="fn-stage" ref={stage.stageRef}>
        {error ? (
          <FeedErrorState message={error} onRetry={retry} />
        ) : isLoading ? (
          <FeedLoadingState poster={mergedVideos[0]?.thumbnailUrl} />
        ) : videos.length === 0 ? (
          <FeedEmptyState tab={initialTab} />
        ) : (
          <FeedSnap
            videos={videos}
            liveIndex={liveIndex}
            geomWithProduct={geomWithProduct}
            geomNoProduct={geomNoProduct}
            soundOn={soundOn}
            viewerId={userId ?? viewerId}
            interactions={interactions}
            showEndCard={showEndCard}
            sheetOpen={!!sheet || !!shareVideo}
            snapRef={snapRef}
            onOpenComments={(videoId) => setSheet({ kind: "comments", videoId })}
            onOpenProduct={(videoId, productId) => setSheet({ kind: "product", videoId, productId })}
            onShareVideo={(video) => setShareVideo(video)}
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
        )}
        <FeedChrome
          tab={initialTab}
          onTabChange={handleTabChange}
          soundOn={soundOn}
          onToggleSound={toggleSound}
          chromeGeom={chromeGeom}
          safeBottom={stage.safeBottom}
        />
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
        onOpenProduct={() => {
          if (videos[liveIndex]) setSheet({ kind: "product", videoId: videos[liveIndex].id });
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
