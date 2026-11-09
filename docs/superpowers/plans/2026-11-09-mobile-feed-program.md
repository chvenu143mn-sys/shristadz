# Mobile (Expo 56) Feed — Program Charter

> **Status: OPEN, separate program.** Greenfield: `apps/mobile` currently has only notifications (no video library, no feed UI, no navigation, no feed API client). Building this is a multi-day effort and is deliberately NOT part of the web branch.

## Goal

A TikTok-style shoppable video feed in the Expo app that consumes the same backend as web (existing `/api/feed` contract + `get_feed_videos` RPC), with native playback.

## Workstreams (each its own plan)

1. **Foundation:** `expo-video` (candidate player), feed screen shell, SafeArea/navigation, session-aware Supabase client (anonymous + authed), feed API client with cursor pagination.
2. **Feedlist:** FlatList tuned virtualization (`pagingEnabled`, small `initialNumToRender`, tuned `windowSize`, stable `video.id` keys, test `removeClippedSubviews`), one-playing-at-a-time, next-player preload via `expo-video` preloading API, release players outside window.
3. **Playback durability:** error recovery, network adaptation (quality via HLS renditions where supported), background/foreground pause, memory guardrails for long sessions.
4. **Engagement + analytics:** like/save/follow/share against existing endpoints, batch events to `/api/events/batch`, PostHog event parity with web.
5. **Verify:** device matrix (low-end Android, iOS), 4G/3G, long sessions; `expo-video` HLS-on-iOS cache caveat explicitly respected (no offline HLS caching design).

## Guardrails

- Never expose `service_role`; use anon/authed keys only.
- Reuse the web feed API contract; do NOT build a second recommendation path.
- Do not regress the existing notification flows.
