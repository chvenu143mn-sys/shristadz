"use client";

import type { FeedVideo } from "@/types/feed";
import type { FeedInteractions } from "../../interactions";
import type { SheetState } from "../types";
import { AuthSheet } from "../../components/AuthSheet";
import dynamic from "next/dynamic";

/**
 * Comments and product sheets are only mounted after an explicit tap, so
 * their modules are split off the initial feed bundle and fetched on first
 * open instead of at boot (both render video players/carousels on open).
 */
const CommentsSheet = dynamic(() =>
  import("../../components/CommentsSheet").then((m) => ({ default: m.CommentsSheet })),
  { ssr: false }
);
const ProductSheet = dynamic(() =>
  import("../../components/ProductSheet").then((m) => ({ default: m.ProductSheet })),
  { ssr: false }
);

type FeedSheetsProps = {
  sheet: SheetState;
  sheetVideo: FeedVideo | undefined;
  authState: "LOADING" | "ANONYMOUS" | "AUTHENTICATED";
  interactions: FeedInteractions;
  onClose: () => void;
  onRequireAuthForComments: (videoId: string) => void;
};

export function FeedSheets({
  sheet,
  sheetVideo,
  authState,
  interactions,
  onClose,
  onRequireAuthForComments,
}: FeedSheetsProps) {
  return (
    <>
      {sheet?.kind === "auth" && (
        <AuthSheet intent={sheet.intent} videoId={sheet.videoId} onClose={onClose} />
      )}
      {sheet?.kind === "comments" && sheetVideo && (
        <CommentsSheet
          videoId={sheet.videoId}
          commentCount={interactions.getVideoState(sheetVideo).commentCount}
          authState={authState}
          onClose={onClose}
          onCommented={interactions.registerComment}
          onRequireAuth={() => onRequireAuthForComments(sheet.videoId)}
        />
      )}
      {sheet?.kind === "product" && sheetVideo && (
        <ProductSheet video={sheetVideo} initialProductId={sheet.productId} onClose={onClose} />
      )}
    </>
  );
}
