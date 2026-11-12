# Mobile (Expo 56) Feed — Program Charter

> **Status: CLOSED / ARCHIVED (decision 2026-11-09).** The native Android/iOS app program is dropped. `apps/mobile` remains in the repo as an archive; no further development, builds, EAS activity, or investments. The web app is the sole product surface. To reopen, reactivate this charter and revisit the device/QA stage (EAS build was blocked pending hermesc exec-bit fix on the cloud builder).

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
