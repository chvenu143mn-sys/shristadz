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
import type { FeedIntent } from "../interactions";

export type SheetState =
  | { kind: "comments"; videoId: string }
  | { kind: "product"; videoId: string; productId?: string }
  | { kind: "auth"; intent: FeedIntent; videoId?: string }
  | null;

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

  useEffect(() => {
    if (!sheet) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") setSheet(null);
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [sheet]);

  const closeSheet = useCallback(() => setSheet(null), []);

  const sheetVideo =
    sheet && sheet.kind !== "auth" ? videos.find((v) => v.id === sheet.videoId) : undefined;

  return (
    <div className="fn-root">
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
            sheetOpen={!!sheet}
            snapRef={snapRef}
            onOpenComments={(videoId) => setSheet({ kind: "comments", videoId })}
            onOpenProduct={(videoId) => setSheet({ kind: "product", videoId })}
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
      </div>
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
