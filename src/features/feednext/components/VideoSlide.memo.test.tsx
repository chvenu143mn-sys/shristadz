import { describe, expect, it } from "vitest";
import { areSlidePropsEqual, type VideoSlideProps } from "./VideoSlide";

function baseProps(): VideoSlideProps {
  const noop = () => {};
  return {
    video: { id: "v1" } as VideoSlideProps["video"],
    index: 2,
    active: true,
    shouldMountVideo: true,
    geometry: {} as VideoSlideProps["geometry"],
    soundOn: false,
    viewerId: null,
    videoState: { liked: false, likeCount: 10, saved: false, saveCount: 3, commentCount: 5 },
    creatorState: { following: false, followerCount: 100 },
    authState: "ANONYMOUS",
    onLike: noop,
    onSave: noop,
    onShare: noop,
    onToggleSound: noop,
    onToggleFollow: noop,
    onOpenComments: noop,
    onOpenProduct: noop,
    onReport: noop,
    onAutoplayBlocked: noop,
  };
}

describe("areSlidePropsEqual", () => {
  it("bails out when only function identities change (fresh closures, fresh state objects)", () => {
    const video = { id: "v1" } as VideoSlideProps["video"];
    const geometry = {} as VideoSlideProps["geometry"];
    const prev: VideoSlideProps = { ...baseProps(), video, geometry };
    const next: VideoSlideProps = {
      ...baseProps(),
      video,
      geometry,
      videoState: { ...prev.videoState },
      creatorState: { ...prev.creatorState },
    };
    expect(areSlidePropsEqual(prev, next)).toBe(true);
  });

  it("re-renders when the slide becomes active or inactive", () => {
    const prev = baseProps();
    expect(areSlidePropsEqual(prev, { ...baseProps(), active: false })).toBe(false);
  });

  it("re-renders when mount window membership flips", () => {
    const prev = baseProps();
    expect(areSlidePropsEqual(prev, { ...baseProps(), shouldMountVideo: false })).toBe(false);
  });

  it("re-renders on like/save/comment count changes", () => {
    const prev = baseProps();
    expect(areSlidePropsEqual(prev, { ...baseProps(), videoState: { ...prev.videoState, liked: true, likeCount: 11 } })).toBe(false);
    expect(areSlidePropsEqual(prev, { ...baseProps(), videoState: { ...prev.videoState, saved: true } })).toBe(false);
    expect(areSlidePropsEqual(prev, { ...baseProps(), videoState: { ...prev.videoState, commentCount: 6 } })).toBe(false);
  });

  it("re-renders on follow changes", () => {
    const prev = baseProps();
    expect(areSlidePropsEqual(prev, { ...baseProps(), creatorState: { ...prev.creatorState, following: true } })).toBe(false);
    expect(areSlidePropsEqual(prev, { ...baseProps(), creatorState: { ...prev.creatorState, followerCount: 101 } })).toBe(false);
  });

  it("re-renders when auth state changes so action closures never go stale", () => {
    const prev = baseProps();
    expect(areSlidePropsEqual(prev, { ...baseProps(), authState: "AUTHENTICATED" })).toBe(false);
  });

  it("re-renders on video, geometry, sound, viewer, or index identity changes", () => {
    const prev = baseProps();
    expect(areSlidePropsEqual(prev, { ...baseProps(), video: { id: "v1" } as VideoSlideProps["video"] })).toBe(false);
    expect(areSlidePropsEqual(prev, { ...baseProps(), geometry: {} as VideoSlideProps["geometry"] })).toBe(false);
    expect(areSlidePropsEqual(prev, { ...baseProps(), soundOn: true })).toBe(false);
    expect(areSlidePropsEqual(prev, { ...baseProps(), viewerId: "u1" })).toBe(false);
    expect(areSlidePropsEqual(prev, { ...baseProps(), index: 3 })).toBe(false);
  });
});
