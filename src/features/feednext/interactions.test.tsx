import { renderHook, act } from '@testing-library/react';
import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';

vi.mock('next/navigation', () => ({
  useRouter: () => ({ replace: vi.fn(), push: vi.fn() }),
}));

const fetchMock = vi.fn(async () => ({
  ok: true,
  status: 200,
  json: async () => ({ following: true }),
}));

vi.stubGlobal('fetch', fetchMock as unknown as typeof fetch);

import { useFeedInteractions } from './interactions';
import { __resetFollowStoreForTests, seedFollowStore } from '@/lib/follow-store';

const flushAnalytics = () => act(() => { vi.advanceTimersByTime(5000); });

const video = (id: string, creatorId: string, isFollowing: boolean) => ({
  id,
  title: `Video ${id}`,
  description: '',
  videoUrl: '',
  thumbnailUrl: '',
  duration: null,
  likeCount: 0,
  commentCount: 0,
  saveCount: 0,
  viewCount: 0,
  isLiked: false,
  isSaved: false,
  createdAt: new Date().toISOString(),
  disclosure: null,
  creator: {
    id: creatorId,
    username: `creator-${creatorId}`,
    name: `Creator ${creatorId}`,
    image: null,
    isVerified: false,
    followerCount: 10,
    isFollowing,
    displayName: null,
  },
  products: [],
  category: null,
});

describe('follow state survives feed remount (For You ↔ Following tab switch)', () => {
  beforeEach(() => {
    vi.useFakeTimers();
    vi.clearAllMocks();
    __resetFollowStoreForTests();
  });

  afterEach(() => {
    act(() => {
      vi.clearAllTimers();
    });
    vi.useRealTimers();
  });

  it('BUG REPRO: optimistic follow persists when the feed remounts with stale server data', async () => {
    const onRequireAuth = vi.fn();

    // Mount 1: user follows creator (server said isFollowing=false)
    const first = renderHook(() =>
      useFeedInteractions({ authState: 'AUTHENTICATED', onRequireAuth })
    );
    const v1 = video('v1', 'c1', false);

    act(() => {
      first.result.current.toggleFollow(v1);
    });

    expect(first.result.current.getCreatorState(v1).following).toBe(true);

    // Mount 2: tab switch remounts FeedContent; server data is STALE (isFollowing=false
    // because the RSC payload was generated before the follow, or replayed from cache)
    const second = renderHook(() =>
      useFeedInteractions({ authState: 'AUTHENTICATED', onRequireAuth })
    );

    await act(async () => {
      await Promise.resolve();
    });

    const v1Stale = video('v1', 'c1', false);
    expect(second.result.current.getCreatorState(v1Stale).following).toBe(true);
    expect(second.result.current.getCreatorState(v1Stale).followerCount).toBe(11);
  });

  it('fresh server truth overrides the optimistic follow on later mounts', async () => {
    const onRequireAuth = vi.fn();
    const first = renderHook(() =>
      useFeedInteractions({ authState: 'AUTHENTICATED', onRequireAuth })
    );
    const v1 = video('v1', 'c1', false);
    act(() => {
      first.result.current.toggleFollow(v1);
    });
    await act(async () => {
      await Promise.resolve();
    });

    // server confirms following=true later (e.g. unfollowed then re-rendered)
    act(() => {
      seedFollowStore([{ creatorId: 'c1', following: false, followerCount: 10 }]);
    });

    const second = renderHook(() =>
      useFeedInteractions({ authState: 'AUTHENTICATED', onRequireAuth })
    );
    const v1Fresh = video('v1', 'c1', false);
    expect(second.result.current.getCreatorState(v1Fresh).following).toBe(false);
  });

  it('server response reconciles optimistic state (server says following=false)', async () => {
    const onRequireAuth = vi.fn();
    fetchMock.mockResolvedValueOnce({
      ok: true,
      status: 200,
      json: async () => ({ following: false }),
    });

    const hook = renderHook(() =>
      useFeedInteractions({ authState: 'AUTHENTICATED', onRequireAuth })
    );
    const v1 = video('v1', 'c1', false);

    act(() => {
      hook.result.current.toggleFollow(v1);
    });
    expect(hook.result.current.getCreatorState(v1).following).toBe(true);

    await act(async () => {
      await Promise.resolve();
    });
    expect(hook.result.current.getCreatorState(v1).following).toBe(false);
    expect(hook.result.current.getCreatorState(v1).followerCount).toBe(10);
  });
});
