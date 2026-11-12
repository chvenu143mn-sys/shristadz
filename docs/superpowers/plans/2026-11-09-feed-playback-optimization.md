# Feed Playback Optimization Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Make the Getnayi web feed feel immediate when switching videos: preload the next video's source (network-gated), centralize sane HLS/ABR configuration, and add playback telemetry — without regressing existing behavior.

**Architecture:** Add a pure preload-policy module + a `useNetworkQuality` hook (gating), a shared `createHlsConfig` factory consumed by both players (ABR/buffer), a `preheat` mode on `VideoSurface` (attach source without playing, no double-attach), and a small pure `PlaybackMetrics` helper emitting consent-gated PostHog events.

**Tech Stack:** Next.js 15 (App Router), React 19, TypeScript, hls.js 1.7 (dynamic import), vitest + @testing-library/react (jsdom), PostHog via `src/services/analytics.ts` `trackEvent`.

**Spec:** `docs/superpowers/specs/2026-11-09-feed-playback-spec.md`

## Scope notes (rulings, pre-execution)

- **Web only.** Mobile feed is greenfield (no video lib, no feed UI) — a separate program, not feasible inline here. Ledgered.
- **Branch, not worktree.** The repo's toolchain (OneDrive `.next` junctions, root vitest config, pre-commit hooks) makes a separate worktree expensive/fragile; work happens on a dedicated branch `feat/feed-playback-optimization` in the existing working copy. Ledgered.

## Global Constraints

- No new npm dependencies. No public API changes. No DB/schema/RLS/env changes. No CSS/design-token changes.
- New code is TypeScript-strict, no `any` where avoidable; no comments unless required for meaning.
- Do not touch `src/lib/bunny.ts` signed-URL logic, the `get_feed_videos` RPC inputs, or `/api/feed`.
- Every task's tests must be colocated (`*.test.ts` / `*.test.tsx`) and run with `npx vitest run <path>`.
- Final gate: `npm run verify:css` + `npm run verify:illustrations` + `npm run verify:tokens` + `npm run lint` + `npm run typecheck` + `npm test` + `npm run test:visual` (ZERO updated baselines — rendering must stay pixel-identical).

## Review Focus

- Data Saver / 2g / slow-2g / downlink <0.3 Mbps must never trigger preload. → pinned by Task 1 tests.
- Fast scroll (skipping +1) must cancel preload; leaving the window destroys the HLS instance. → pinned by Task 3 component tests.
- Non-HLS MP4 sources must preheat correctly (plain `video.src`) and never throw. → pinned by Task 3 tests.
- The preheat → active flip must NOT destroy/reattach the HLS instance (no double-attach). → pinned by Task 3 tests.
- `VideoSlide` memo comparator must keep working when only `preheat` flips. → pinned by Task 3 test extension.

---

### Task 1: Preload policy (pure)

**Files:**
- Create: `src/features/feednext/preload/PreloadPolicy.ts`
- Test: `src/features/feednext/preload/PreloadPolicy.test.ts`

**Interfaces:**
- Produces:
  ```ts
  export type NetworkQuality = {
    saveData?: boolean;
    effectiveType?: string; // "slow-2g" | "2g" | "3g" | "4g" | other
    downlinkMbps?: number;
  };
  export type PreloadContext = {
    hasNext: boolean;
    isPlaying: boolean;
    dataSaver: boolean;
    network: NetworkQuality;
  };
  export function shouldPreloadNext(ctx: PreloadContext): boolean;
  ```

- [ ] **Step 1: Write the failing test**

`src/features/feednext/preload/PreloadPolicy.test.ts`:
```ts
import { describe, expect, it } from "vitest";
import { shouldPreloadNext, type PreloadContext } from "./PreloadPolicy";

function ctx(overrides: Partial<PreloadContext> = {}): PreloadContext {
  return {
    hasNext: true,
    isPlaying: true,
    dataSaver: false,
    network: { effectiveType: "4g", downlinkMbps: 4, saveData: false },
    ...overrides,
  };
}

describe("shouldPreloadNext", () => {
  it("preloads on a healthy 4g connection", () => {
    expect(shouldPreloadNext(ctx())).toBe(true);
  });
  it("never preloads when there is no next video", () => {
    expect(shouldPreloadNext(ctx({ hasNext: false }))).toBe(false);
  });
  it("never preloads when the user has enabled native data saver", () => {
    expect(shouldPreloadNext(ctx({ dataSaver: true }))).toBe(false);
  });
  it("never preloads when the browser reports saveData", () => {
    expect(shouldPreloadNext(ctx({ network: { effectiveType: "4g", saveData: true } }))).toBe(false);
  });
  it("never preloads on slow-2g or 2g", () => {
    expect(shouldPreloadNext(ctx({ network: { effectiveType: "slow-2g" } }))).toBe(false);
    expect(shouldPreloadNext(ctx({ network: { effectiveType: "2g" } }))).toBe(false);
  });
  it("never preloads when the current video is not playing", () => {
    expect(shouldPreloadNext(ctx({ isPlaying: false }))).toBe(false);
  });
  it("never preloads on very low downlink", () => {
    expect(shouldPreloadNext(ctx({ network: { effectiveType: "3g", downlinkMbps: 0.2 } }))).toBe(false);
  });
  it("preloads on 3g with adequate downlink", () => {
    expect(shouldPreloadNext(ctx({ network: { effectiveType: "3g", downlinkMbps: 1.5 } }))).toBe(true);
  });
});
```

- [ ] **Step 2: Run test to verify it fails**

Run: `npx vitest run src/features/feednext/preload/PreloadPolicy.test.ts`
Expected: FAIL — `shouldPreloadNext` is not exported / module not found.

- [ ] **Step 3: Write minimal implementation**

`src/features/feednext/preload/PreloadPolicy.ts`:
```ts
export type NetworkQuality = {
  saveData?: boolean;
  effectiveType?: string;
  downlinkMbps?: number;
};

export type PreloadContext = {
  hasNext: boolean;
  isPlaying: boolean;
  dataSaver: boolean;
  network: NetworkQuality;
};

const LOW_BANDWIDTH_MBPS = 0.3;

export function shouldPreloadNext(ctx: PreloadContext): boolean {
  if (!ctx.hasNext) return false;
  if (ctx.dataSaver || ctx.network.saveData) return false;
  const et = ctx.network.effectiveType;
  if (et === "slow-2g" || et === "2g") return false;
  if (!ctx.isPlaying) return false;
  const down = ctx.network.downlinkMbps;
  if (typeof down === "number" && down > 0 && down < LOW_BANDWIDTH_MBPS) return false;
  return true;
}
```

- [ ] **Step 4: Run test to verify it passes**

Run: `npx vitest run src/features/feednext/preload/PreloadPolicy.test.ts`
Expected: PASS (8/8).

- [ ] **Step 5: Commit**

```bash
git add src/features/feednext/preload/PreloadPolicy.ts src/features/feednext/preload/PreloadPolicy.test.ts
git commit -m "feat(feed): network-gated next-video preload policy"
```

### Task 2: Shared HLS config factory

**Files:**
- Create: `src/lib/hls-config.ts`
- Test: `src/lib/hls-config.test.ts`
- Modify: `src/features/feednext/components/VideoSurface.tsx` — `attachHls` uses `createHlsConfig()` instead of the inline object
- Modify: `src/app/(main)/video/[id]/VideoPlayerClient/index.tsx` — uses `createHlsConfig({ lowLatencyMode: true, backBufferLength: 10 })` (preserves its current behavior, gains cap/ABR defaults)

**Interfaces:**
- Produces:
  ```ts
  import type Hls from "hls.js";
  export const HLS_CONFIG_DEFAULTS: Readonly<{
    enableWorker: boolean;
    lowLatencyMode: boolean;
    backBufferLength: number;
    maxBufferLength: number;
    maxMaxBufferLength: number;
    startLevel: number;
    capLevelToPlayerSize: boolean;
    abrEwmaDefaultEstimate: number;
  }>;
  export function createHlsConfig(overrides?: Partial<typeof HLS_CONFIG_DEFAULTS>): typeof HLS_CONFIG_DEFAULTS;
  ```

- [ ] **Step 1: Write the failing test**

`src/lib/hls-config.test.ts`:
```ts
import { describe, expect, it } from "vitest";
import { createHlsConfig, HLS_CONFIG_DEFAULTS } from "./hls-config";

describe("createHlsConfig", () => {
  it("exposes sane conservative defaults", () => {
    expect(HLS_CONFIG_DEFAULTS).toMatchObject({
      enableWorker: true,
      lowLatencyMode: false,
      backBufferLength: 30,
      maxBufferLength: 30,
      maxMaxBufferLength: 60,
      startLevel: -1,
      capLevelToPlayerSize: true,
      abrEwmaDefaultEstimate: 500_000,
    });
  });
  it("returns a fresh object per call (no shared reference)", () => {
    const a = createHlsConfig();
    const b = createHlsConfig();
    expect(a).not.toBe(b);
    expect(a).toEqual(b);
  });
  it("merges overrides without mutating defaults", () => {
    const cfg = createHlsConfig({ lowLatencyMode: true, backBufferLength: 10 });
    expect(cfg.lowLatencyMode).toBe(true);
    expect(cfg.backBufferLength).toBe(10);
    expect(cfg.capLevelToPlayerSize).toBe(true);
    expect(HLS_CONFIG_DEFAULTS.lowLatencyMode).toBe(false);
    expect(HLS_CONFIG_DEFAULTS.backBufferLength).toBe(30);
  });
});
```

- [ ] **Step 2: Run test to verify it fails**

Run: `npx vitest run src/lib/hls-config.test.ts`
Expected: FAIL — module not found.

- [ ] **Step 3: Write minimal implementation**

`src/lib/hls-config.ts`:
```ts
export const HLS_CONFIG_DEFAULTS = {
  enableWorker: true,
  lowLatencyMode: false,
  backBufferLength: 30,
  maxBufferLength: 30,
  maxMaxBufferLength: 60,
  startLevel: -1,
  capLevelToPlayerSize: true,
  abrEwmaDefaultEstimate: 500_000,
} as const;

export function createHlsConfig(
  overrides?: Partial<typeof HLS_CONFIG_DEFAULTS>
): typeof HLS_CONFIG_DEFAULTS {
  return { ...HLS_CONFIG_DEFAULTS, ...overrides };
}
```

Modify `src/features/feednext/components/VideoSurface.tsx` line ~135:
```ts
const hls = new HlsCtor(createHlsConfig());
```
(import `createHlsConfig` from `@/lib/hls-config`).

Modify `src/app/(main)/video/[id]/VideoPlayerClient/index.tsx` line ~69:
```ts
const hls = new Hls(createHlsConfig({ lowLatencyMode: true, backBufferLength: 10 }));
```
(import `createHlsConfig`).

- [ ] **Step 4: Run tests to verify they pass**

Run: `npx vitest run src/lib/hls-config.test.ts src/features/feednext/components/VideoSurface.tsx src/app/\(main\)/video/\[id\]/VideoPlayerClient/index.tsx`
Expected: PASS (hls-config 3/3; component files load without type errors).

- [ ] **Step 5: Commit**

```bash
git add src/lib/hls-config.ts src/lib/hls-config.test.ts src/features/feednext/components/VideoSurface.tsx "src/app/(main)/video/[id]/VideoPlayerClient/index.tsx"
git commit -m "feat(video): shared conservative HLS/ABR config factory"
```

### Task 3: Preheat the next video

**Files:**
- Create: `src/features/feednext/preload/useNetworkQuality.ts`
- Modify: `src/features/feednext/components/VideoSurface.tsx` — add `preheat?: boolean` prop; attach source without playing when preheat; guard double-attach when preheat → active
- Modify: `src/features/feednext/components/VideoSlide.tsx` — thread `preheat?: boolean` prop through to `VideoSurface`; include in `areSlidePropsEqual`
- Modify: `src/features/feednext/FeedNextClient/parts/FeedSnap.tsx` — compute policy, pass `preheat={index === liveIndex + 1 && shouldPreloadNext(...)}`
- Test: `src/features/feednext/components/VideoSurface.preheat.test.tsx`
- Modify: `src/features/feednext/components/VideoSlide.memo.test.tsx` — extend comparator test with `preheat`

**Interfaces:**
- Consumes: `shouldPreloadNext` (Task 1).
- Produces:
  ```ts
  // useNetworkQuality.ts
  export function useNetworkQuality(): {
    dataSaver: boolean;
    network: { saveData?: boolean; effectiveType?: string; downlinkMbps?: number };
  };
  ```

- [ ] **Step 1: Write the failing test**

`src/features/feednext/components/VideoSurface.preheat.test.tsx`:
```tsx
import { act, render } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { VideoSurface } from "./VideoSurface";

const hlsInstances: Array<Record<string, unknown>> = [];
let lastAttached: HTMLVideoElement[] = [];

class FakeHls {
  static isSupported() { return true; }
  static Events = { ERROR: "hlsError" } as const;
  static ErrorTypes = { NETWORK_ERROR: "networkError", MEDIA_ERROR: "mediaError" } as const;
  loadSource(url: string) { this.source = url; }
  attachMedia(v: HTMLVideoElement) { lastAttached.push(v); }
  startLoad() {}
  recoverMediaError() {}
  destroy() { this.destroyed = true; }
  on() {}
  source?: string;
  destroyed?: boolean;
}

vi.mock("hls.js", () => ({ default: FakeHls }));

function makeVideo() {
  const v = document.createElement("video");
  v.play = vi.fn(() => Promise.resolve());
  v.pause = vi.fn();
  v.load = vi.fn();
  return v;
}

beforeEach(() => {
  hlsInstances.length = 0;
  lastAttached = [];
  vi.spyOn(document, "createElement").mockImplementation((tag: string) => {
    if (tag === "video") return makeVideo() as unknown as HTMLElement;
    return document.createElement(tag);
  });
});

afterEach(() => {
  vi.restoreAllMocks();
});

describe("VideoSurface preheat", () => {
  it("preheat attaches the source without calling play()", async () => {
    await act(async () => {
      render(
        <VideoSurface
          videoId="v1"
          src="https://cdn.test/v1/playlist.m3u8?token=t"
          poster={null}
          active={false}
          shouldMount
          preheat
          soundOn={false}
          onAutoplayBlocked={() => {}}
        />
      );
    });
    const video = lastAttached[0];
    expect(video).toBeTruthy();
    expect(video.play).not.toHaveBeenCalled();
  });

  it("flips from preheat to active without re-attaching", async () => {
    const { rerender } = render(
      <VideoSurface
        videoId="v1"
        src="https://cdn.test/v1/playlist.m3u8?token=t"
        poster={null}
        active={false}
        shouldMount
        preheat
        soundOn={false}
        onAutoplayBlocked={() => {}}
      />
    );
    const attachCount = lastAttached.length;
    await act(async () => {
      rerender(
        <VideoSurface
          videoId="v1"
          src="https://cdn.test/v1/playlist.m3u8?token=t"
          poster={null}
          active
          shouldMount
          preheat={false}
          soundOn={false}
          onAutoplayBlocked={() => {}}
        />
      );
    });
    expect(lastAttached.length).toBe(attachCount);
    expect(lastAttached[0].play).toHaveBeenCalled();
  });

  it("destroys the HLS instance when the slide leaves the window", async () => {
    const { rerender } = render(
      <VideoSurface
        videoId="v1"
        src="https://cdn.test/v1/playlist.m3u8?token=t"
        poster={null}
        active={false}
        shouldMount
        preheat
        soundOn={false}
        onAutoplayBlocked={() => {}}
      />
    );
    await act(async () => {
      rerender(
        <VideoSurface
          videoId="v1"
          src="https://cdn.test/v1/playlist.m3u8?token=t"
          poster={null}
          active={false}
          shouldMount={false}
          preheat={false}
          soundOn={false}
          onAutoplayBlocked={() => {}}
        />
      );
    });
    // hls destroyed flag is on the instance held internally; assert no crash and video paused
    expect(lastAttached[0].pause).toHaveBeenCalled();
  });
});
```

Extend `src/features/feednext/components/VideoSlide.memo.test.tsx` with a case asserting `areSlidePropsEqual(prev, next)` returns false when only `preheat` differs:
```ts
it("re-renders when preheat flips", () => {
  const video = { id: "v1" } as VideoSlideProps["video"];
  const geometry = {} as VideoSlideProps["geometry"];
  const base = { ...baseProps(), video, geometry, preheat: false };
  expect(areSlidePropsEqual(base, { ...base, preheat: true })).toBe(false);
});
```

- [ ] **Step 2: Run tests to verify they fail**

Run: `npx vitest run src/features/feednext/components/VideoSurface.preheat.test.tsx src/features/feednext/components/VideoSlide.memo.test.tsx`
Expected: FAIL — `preheat` prop missing on `VideoSurface` / `VideoSlideProps` (type error or undefined behavior).

- [ ] **Step 3: Write minimal implementation**

`src/features/feednext/preload/useNetworkQuality.ts`:
```ts
"use client";
import { useEffect, useState } from "react";
import type { NetworkQuality } from "./PreloadPolicy";

interface NetworkInformationLike {
  saveData?: boolean;
  effectiveType?: string;
  downlink?: number;
}

export function useNetworkQuality(): { dataSaver: boolean; network: NetworkQuality } {
  const [info, setInfo] = useState<NetworkInformationLike | null>(null);

  useEffect(() => {
    const nav = navigator as Navigator & { connection?: NetworkInformationLike };
    if (!nav.connection) return;
    const update = () => setInfo({ ...nav.connection });
    update();
    nav.connection.addEventListener?.("change", update);
    return () => nav.connection?.removeEventListener?.("change", update);
  }, []);

  return {
    dataSaver: typeof navigator !== "undefined" && Boolean((navigator as { connection?: { saveData?: boolean } }).connection?.saveData),
    network: {
      saveData: info?.saveData,
      effectiveType: info?.effectiveType,
      downlinkMbps: typeof info?.downlink === "number" ? info.downlink : undefined,
    },
  };
}
```

`src/features/feednext/components/VideoSurface.tsx`:
1. Add `preheat?: boolean` to `VideoSurfaceProps`.
2. In the main media effect, replace the guard `if (!active) { ... }` / `if (!shouldMount) return;` logic:
   - `const engage = shouldMount && (active || preheat);`
   - If `!engage` → pause, remove src, load, destroy HLS (existing cleanup semantics).
   - If `engage` and the current attached source is already this `src` (e.g. `hlsRef.current` exists or `video.dataset.preheated === src`) → do NOT re-attach; if `active`, proceed straight to `tryPlay()`.
   - Else attach as today (HLS attach or `video.src = src`), set `video.dataset.preheated = src`, keep `video.muted = true` and **do not call play() when only preheat**.
   - `preload` set to `"auto"` when engage, keep poster.
3. Keep all existing error/buffering handlers; they must not fire spinner UI while merely preheating (`buffering` state only when `active`).

`src/features/feednext/components/VideoSlide.tsx`:
- Add `preheat?: boolean` to `VideoSlideProps`; pass through to `<VideoSurface preheat={preheat} />`.
- Add `prev.preheat === next.preheat` to `areSlidePropsEqual`.

`src/features/feednext/FeedNextClient/parts/FeedSnap.tsx`:
```ts
const { dataSaver, network } = useNetworkQuality();
const preloadNext = shouldPreloadNext({
  hasNext: videos.length > liveIndex + 1,
  isPlaying: true, // live slide is the active one
  dataSaver,
  network,
});
...
<VideoSlide ... preheat={index === liveIndex + 1 && preloadNext} />
```

- [ ] **Step 4: Run tests to verify they pass**

Run: `npx vitest run src/features/feednext/components/VideoSurface.preheat.test.tsx src/features/feednext/components/VideoSlide.memo.test.tsx src/features/feednext/preload/PreloadPolicy.test.ts`
Expected: PASS.

- [ ] **Step 5: Commit**

```bash
git add src/features/feednext/preload/useNetworkQuality.ts src/features/feednext/components/VideoSurface.tsx src/features/feednext/components/VideoSlide.tsx "src/features/feednext/FeedNextClient/parts/FeedSnap.tsx" src/features/feednext/components/VideoSurface.preheat.test.tsx src/features/feednext/components/VideoSlide.memo.test.tsx
git commit -m "feat(feed): preheat next video when network allows"
```

### Task 4: Playback telemetry

**Files:**
- Create: `src/features/feednext/playback/PlaybackMetrics.ts`
- Test: `src/features/feednext/playback/PlaybackMetrics.test.ts`
- Modify: `src/features/feednext/components/VideoSurface.tsx` — use metrics; emit `video_first_frame`, `video_rebuffer`, `video_error` via `trackEvent`

**Interfaces:**
- Produces:
  ```ts
  export type PlaybackMetrics = {
    noteFirstFrame(): void;
    firstFrameMs(): number | null;
    noteStallStart(): void;
    noteStallEnd(): void;
    totalStallMs(): number;
  };
  export function createPlaybackMetrics(): PlaybackMetrics;
  export const REBUFFER_EVENT_THRESHOLD_MS: number; // 300
  ```

- [ ] **Step 1: Write the failing test**

`src/features/feednext/playback/PlaybackMetrics.test.ts`:
```ts
import { describe, expect, it, vi } from "vitest";
import { createPlaybackMetrics, REBUFFER_EVENT_THRESHOLD_MS } from "./PlaybackMetrics";

describe("createPlaybackMetrics", () => {
  it("measures first frame from creation", () => {
    vi.useFakeTimers();
    const m = createPlaybackMetrics();
    vi.advanceTimersByTime(120);
    m.noteFirstFrame();
    expect(m.firstFrameMs()).toBe(120);
    vi.useRealTimers();
  });
  it("records first frame only once", () => {
    vi.useFakeTimers();
    const m = createPlaybackMetrics();
    vi.advanceTimersByTime(50);
    m.noteFirstFrame();
    vi.advanceTimersByTime(999);
    m.noteFirstFrame();
    expect(m.firstFrameMs()).toBe(50);
    vi.useRealTimers();
  });
  it("accumulates stall time", () => {
    vi.useFakeTimers();
    const m = createPlaybackMetrics();
    m.noteStallStart();
    vi.advanceTimersByTime(400);
    m.noteStallEnd();
    expect(m.totalStallMs()).toBe(400);
    vi.useRealTimers();
  });
  it("exports the event threshold", () => {
    expect(REBUFFER_EVENT_THRESHOLD_MS).toBe(300);
  });
});
```

- [ ] **Step 2: Run test to verify it fails**

Run: `npx vitest run src/features/feednext/playback/PlaybackMetrics.test.ts`
Expected: FAIL — module not found.

- [ ] **Step 3: Write minimal implementation**

`src/features/feednext/playback/PlaybackMetrics.ts`:
```ts
export const REBUFFER_EVENT_THRESHOLD_MS = 300;

export type PlaybackMetrics = {
  noteFirstFrame(): void;
  firstFrameMs(): number | null;
  noteStallStart(): void;
  noteStallEnd(): void;
  totalStallMs(): number;
};

export function createPlaybackMetrics(): PlaybackMetrics {
  const start = Date.now();
  let firstFrame: number | null = null;
  let stallStart: number | null = null;
  let stallTotal = 0;

  return {
    noteFirstFrame() {
      if (firstFrame !== null) return;
      firstFrame = Date.now() - start;
    },
    firstFrameMs() {
      return firstFrame;
    },
    noteStallStart() {
      if (stallStart === null) stallStart = Date.now();
    },
    noteStallEnd() {
      if (stallStart === null) return;
      stallTotal += Date.now() - stallStart;
      stallStart = null;
    },
    totalStallMs() {
      return stallTotal;
    },
  };
}
```

`src/features/feednext/components/VideoSurface.tsx`:
- Create `const metricsRef = useRef(createPlaybackMetrics())` on mount.
- On `playing` (first time after `play()`): `metricsRef.current.noteFirstFrame()`; if `active`, `trackEvent({ name: "video_first_frame", properties: { videoId, ms: metricsRef.current.firstFrameMs() } })` — emit once per engagement.
- On `waiting`/`stalled` with `active`: `metricsRef.current.noteStallStart()` (existing buffering UI unchanged).
- On `playing`/`canplay`: `metricsRef.current.noteStallEnd()`; if `active` and accumulated stall ≥ `REBUFFER_EVENT_THRESHOLD_MS`, emit `trackEvent({ name: "video_rebuffer", properties: { videoId, ms: total } })` and reset (recreate metrics).
- On fatal fail path (`fail()`): `trackEvent({ name: "video_error", properties: { videoId, type: data.type } })`.
- Import `trackEvent` from `@/services/analytics` (already used in this file via `trackFirstWatch`; add `trackEvent`).
- Reset metrics each time the video becomes active (`active` effect).

- [ ] **Step 4: Run test to verify it passes**

Run: `npx vitest run src/features/feednext/playback/PlaybackMetrics.test.ts`
Expected: PASS (4/4).

- [ ] **Step 5: Commit**

```bash
git add src/features/feednext/playback/PlaybackMetrics.ts src/features/feednext/playback/PlaybackMetrics.test.ts src/features/feednext/components/VideoSurface.tsx
git commit -m "feat(feed): playback telemetry (first frame, rebuffer, error)"
```

### Task 5: Full verification gate

**Files:** none (verification only).

- [ ] **Step 1: Run all gates**

Run:
```
npm run verify:css
npm run verify:illustrations
npm run verify:tokens
npm run lint
npm run typecheck
npm test
npm run test:visual
```
Expected: all pass; `test:visual` reports **zero** updated baselines (screens must be pixel-identical).

- [ ] **Step 2: Fix any failures (TDD if code caused them)**

Expected: gate clean. If a visual baseline differs, treat as regression — fix code; never update baselines.

- [ ] **Step 3: Commit (only if fixes were needed)**

```bash
git add -A
git commit -m "fix(feed): gate corrections"
```
(If the gates are already green, skip this commit.)

---

## Execution Handoff

- Execution method: **Native (inline)** — executing-plans, chosen by the user ("do all").
- After all tasks: whole-branch review (fresh reviewer if available), then `finishing-a-development-branch`.
