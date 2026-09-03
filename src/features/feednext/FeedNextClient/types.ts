import type { FeedIntent } from "../interactions";

export type SheetState =
  | { kind: "comments"; videoId: string }
  | { kind: "product"; videoId: string; productId?: string }
  | { kind: "report"; videoId: string }
  | { kind: "auth"; intent: FeedIntent; videoId?: string }
  | null;
