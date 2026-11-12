import { describe, expect, it } from "vitest";

import type { FeedPage, FeedVideo } from "./api";
import { FEED_LIST_INITIAL_STATE, feedListReducer } from "./feedList";
import type { FeedListState } from "./feedList";

function makeVideo(id: string): FeedVideo {
  return {
    id,
    title: `Video ${id}`,
    description: "",
    videoUrl: `https://cdn.example/v/${id}.m3u8`,
    thumbnailUrl: `https://cdn.example/t/${id}.jpg`,
    duration: 30,
    contentType: "video/hls",
    disclosure: null,
    viewCount: 0,
    likeCount: 0,
    commentCount: 0,
    saveCount: 0,
    isLiked: false,
    isSaved: false,
    createdAt: "2026-11-09T00:00:00Z",
    category: null,
    creator: {
      id: "c1",
      username: "u1",
      name: "U One",
      image: null,
      isVerified: false,
      followerCount: 0,
      isFollowing: false,
      displayName: null,
      tagline: null,
    },
    products: [],
  };
}

function page(ids: string[], nextCursor?: string): FeedPage {
  return { videos: ids.map(makeVideo), nextCursor, viewerId: null };
}

const idle: FeedListState = { ...FEED_LIST_INITIAL_STATE };

describe("feedListReducer", () => {
  it("starts idle and enters loading on the first loadStart", () => {
    const next = feedListReducer(idle, { type: "loadStart" });
    expect(next.status).toBe("loading");
    expect(next.error).toBeUndefined();
    expect(next.videos).toEqual([]);
  });

  it("initial load replaces videos, stores the cursor and settles to idle", () => {
    const afterStart = feedListReducer(idle, { type: "loadStart" });
    const next = feedListReducer(afterStart, { type: "loadSuccess", page: page(["a", "b"], "cur-1"), mode: "initial" });
    expect(next.status).toBe("idle");
    expect(next.videos.map((v) => v.id)).toEqual(["a", "b"]);
    expect(next.nextCursor).toBe("cur-1");
    expect(next.error).toBeUndefined();
  });

  it("append concatenates new videos after existing ones", () => {
    const loaded = feedListReducer(idle, { type: "loadSuccess", page: page(["a", "b"], "cur-1"), mode: "initial" });
    const next = feedListReducer(loaded, { type: "loadSuccess", page: page(["c"], "cur-2"), mode: "append" });
    expect(next.videos.map((v) => v.id)).toEqual(["a", "b", "c"]);
    expect(next.nextCursor).toBe("cur-2");
  });

  it("append dedupes by video id, keeping first occurrence order", () => {
    const loaded = feedListReducer(idle, { type: "loadSuccess", page: page(["a", "b"], "cur-1"), mode: "initial" });
    const next = feedListReducer(loaded, { type: "loadSuccess", page: page(["b", "c", "a"], "cur-2"), mode: "append" });
    expect(next.videos.map((v) => v.id)).toEqual(["a", "b", "c"]);
  });

  it("append with no next cursor clears it (end of feed)", () => {
    const loaded = feedListReducer(idle, { type: "loadSuccess", page: page(["a"], "cur-1"), mode: "initial" });
    const next = feedListReducer(loaded, { type: "loadSuccess", page: page(["b"], undefined), mode: "append" });
    expect(next.nextCursor).toBeUndefined();
  });

  it("refresh replaces the list wholesale and updates the cursor", () => {
    const loaded = feedListReducer(idle, { type: "loadSuccess", page: page(["a", "b"], "cur-1"), mode: "initial" });
    const next = feedListReducer(loaded, { type: "loadSuccess", page: page(["x", "y"], "cur-9"), mode: "refresh" });
    expect(next.videos.map((v) => v.id)).toEqual(["x", "y"]);
    expect(next.nextCursor).toBe("cur-9");
  });

  it("failure sets status error, keeps videos and stores the message", () => {
    const loaded = feedListReducer(idle, { type: "loadSuccess", page: page(["a"], "cur-1"), mode: "initial" });
    const afterStart = feedListReducer(loaded, { type: "loadStart" });
    const next = feedListReducer(afterStart, { type: "loadFailure", message: "network down" });
    expect(next.status).toBe("error");
    expect(next.error).toBe("network down");
    expect(next.videos.map((v) => v.id)).toEqual(["a"]);
  });

  it("loadStart on a non-empty list with a cursor enters paging", () => {
    const loaded = feedListReducer(idle, { type: "loadSuccess", page: page(["a"], "cur-1"), mode: "initial" });
    expect(feedListReducer(loaded, { type: "loadStart" }).status).toBe("paging");
  });

  it("loadStart on a non-empty list without a cursor enters refreshing", () => {
    const loaded = feedListReducer(idle, { type: "loadSuccess", page: page(["a"], undefined), mode: "initial" });
    expect(feedListReducer(loaded, { type: "loadStart" }).status).toBe("refreshing");
  });

  it("reset returns to the initial state", () => {
    const loaded = feedListReducer(idle, { type: "loadSuccess", page: page(["a", "b"], "cur-1"), mode: "initial" });
    const failed = feedListReducer(loaded, { type: "loadFailure", message: "boom" });
    const next = feedListReducer(failed, { type: "reset" });
    expect(next).toEqual(FEED_LIST_INITIAL_STATE);
  });

  it("never mutates the previous state", () => {
    const loaded = feedListReducer(idle, { type: "loadSuccess", page: page(["a", "b"], "cur-1"), mode: "initial" });
    const beforeVideos = loaded.videos;
    const beforeCursor = loaded.nextCursor;

    const afterAppend = feedListReducer(loaded, { type: "loadSuccess", page: page(["b", "c"], "cur-2"), mode: "append" });

    expect(loaded.videos).toBe(beforeVideos);
    expect(loaded.nextCursor).toBe(beforeCursor);
    expect(afterAppend.videos).not.toBe(beforeVideos);
    expect(afterAppend.videos.map((v) => v.id)).toEqual(["a", "b", "c"]);
  });
});
