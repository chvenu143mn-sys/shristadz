"use client";

import type { FeedVideo } from "@/features/feed/FeedDataSource";
import type { FeedInteractions } from "../../interactions";
import type { SheetState } from "../types";
import { AuthSheet } from "../../components/AuthSheet";
import { CommentsSheet } from "../../components/CommentsSheet";
import { ProductSheet } from "../../components/ProductSheet";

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
