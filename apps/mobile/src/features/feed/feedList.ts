/**
 * Pure list-state reducer for infinite-scroll feed paging. No React, no
 * storage — fully testable in isolation.
 *
 * Status model:
 * - `loadStart` picks the in-flight status from the current list:
 *   empty list → "loading", non-empty with a next cursor → "paging",
 *   non-empty without a next cursor (pull-to-refresh at the end) → "refreshing".
 * - `loadSuccess` settles back to "idle" regardless of mode.
 * - `loadFailure` → "error" and preserves the existing videos.
 */

import type { FeedPage, FeedVideo } from "./api";

export type FeedListStatus = "idle" | "loading" | "refreshing" | "paging" | "error";

export interface FeedListState {
  videos: FeedVideo[];
  nextCursor?: string;
  status: FeedListStatus;
  error?: string;
}

export type FeedLoadMode = "initial" | "append" | "refresh";

export type FeedListAction =
  | { type: "loadStart" }
  | { type: "loadSuccess"; page: FeedPage; mode: FeedLoadMode }
  | { type: "loadFailure"; message: string }
  | { type: "reset" };

export const FEED_LIST_INITIAL_STATE: FeedListState = {
  videos: [],
  status: "idle",
};

function appendDedupe(existing: FeedVideo[], incoming: FeedVideo[]): FeedVideo[] {
  const seen = new Set<string>(existing.map((video) => video.id));
  const merged = [...existing];
  for (const video of incoming) {
    if (!seen.has(video.id)) {
      seen.add(video.id);
      merged.push(video);
    }
  }
  return merged;
}

export function feedListReducer(state: FeedListState, action: FeedListAction): FeedListState {
  switch (action.type) {
    case "loadStart": {
      const hasVideos = state.videos.length > 0;
      return {
        ...state,
        status: hasVideos ? (state.nextCursor ? "paging" : "refreshing") : "loading",
        error: undefined,
      };
    }

    case "loadSuccess": {
      if (action.mode === "append") {
        return {
          videos: appendDedupe(state.videos, action.page.videos),
          nextCursor: action.page.nextCursor,
          status: "idle",
          error: undefined,
        };
      }
      // "initial" and "refresh" both replace the list wholesale.
      return {
        videos: action.page.videos,
        nextCursor: action.page.nextCursor,
        status: "idle",
        error: undefined,
      };
    }

    case "loadFailure":
      return { ...state, status: "error", error: action.message };

    case "reset":
      return { ...FEED_LIST_INITIAL_STATE };
  }
}
