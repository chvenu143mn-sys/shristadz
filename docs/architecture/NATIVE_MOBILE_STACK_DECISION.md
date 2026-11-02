# Native Mobile Stack Decision (ADR)

- **Status:** Accepted (Draft for review — no native code has shipped yet)
- **Date:** 2026-11-01
- **Deciders:** Getnayi engineering (architecture lead)
- **Technical story:** Part 2 of the unified notification platform

## Context

Getnayi is a video-first social commerce platform. Today the only client that
receives push is the Next.js PWA (Web Push via VAPID + service worker). Native
Android and iOS applications do not exist yet. We must choose the mobile stack
now because it determines:

- How much of the existing TypeScript contract can be reused.
- How push registration, delivery, and deep linking integrate with the
  already-built Supabase notification engine.
- How the app will be built, signed, and distributed later.

The notification backend is already fully built and production-deployed:

- `device_registrations` table (FCM tokens, platform ANDROID/IOS, tokens never
  exposed to clients, RLS deny-all + owner-scoped SECURITY DEFINER RPCs).
- `upsert_device_registration(...)` / `revoke_device_registration(token)` /
  `revoke_all_device_registrations()` — all derive the user from
  `auth.uid()`, never from a client-supplied user id.
- `send-push` Edge Function with an FCM HTTP v1 provider adapter (data-only
  payloads, `schemaVersion: "1"`, `notificationId`/`type`/`route`/`title`/
  `body`); the FCM path is currently **dormant** because no Firebase project /
  service account exists yet.
- `get_my_notification_preferences` / `set_my_notification_preferences` RPCs.
- `GET /api/notifications` (cursor paginated) and `PATCH /api/notifications`
  (mark read) for the notification center.

The mobile stack must therefore primarily be a **client** of this existing
backend, not a second notification system.

## Considered options

| Option | Code sharing | Native push (FCM/APNs) | Supabase auth | Video | Build/distribution | Maintainability |
|---|---|---|---|---|---|---|
| **React Native + Expo (dev builds/EAS)** | High — TypeScript, same types/contracts | High via React Native Firebase; APNs through Firebase | First-class via `@supabase/supabase-js` | Good (expo-video / community libs) | EAS handles signing/OTA | High — large ecosystem, docs, tooling |
| React Native CLI (bare) | High | High | First-class | Good | Manual signing/provisioning | Medium — more native plumbing, less tooling |
| Flutter | Low — Dart, must duplicate contracts | High | Via third-party Dart packages | Good | Medium | Medium — separate skill set, not TS |
| Native Kotlin + Swift | Very low — two full codebases | Highest | Manual | Best | Full manual | Low — two teams/languages |

## Decision

**React Native + Expo (SDK 56, development builds + EAS) with React Native
Firebase Messaging.**

Reasoning:

1. **Stack fit.** The team is a TypeScript/React/Next.js shop. Expo keeps the
   mobile codebase in TypeScript and lets us reuse the exact notification type
   registry, route contracts, and API shapes already defined in
   `src/lib/notifications/types.ts` and the Supabase RPC signatures.
2. **Native push is NOT delegated to Expo Push Service.** FCM delivery is done
   with React Native Firebase (`@react-native-firebase/app`,
   `@react-native-firebase/messaging`), which wraps the native Firebase SDKs.
   APNs is configured through Firebase for iOS. Expo Push Service is not used
   as a messaging provider (spec Part 2).
3. **Custom native code is required** (React Native Firebase adds native code),
   so development builds / EAS are mandatory; Expo Go is insufficient. We
   accept this and document it in the setup guide.
4. **Supabase integration** uses `@supabase/supabase-js` with the same
   `auth.uid()`-derived RPCs as the web app, so device ownership rules are
   identical across platforms.
5. **Ecological risk is acceptable.** The Expo + RNFirebase pairing is the
   documented, widely used path (`docs.expo.dev/guides/using-firebase`). No
   conflicting SDKs; exactly one background message handler.

## Consequences

- **Positive:** single language; shared contracts; fast iteration; EAS
  simplifies signing and future store distribution; OTA updates available.
- **Negative:** Expo release cadence must be tracked; `google-services.json`
  (Android) and Firebase iOS config must be wired per environment; RNFirebase
  cannot run in Expo Go — a dev build is required for any push work.
- **Costs:** native modules mean `pod install` on iOS and a longer first build;
  EAS Build minutes; Firebase project needed before FCM can be verified.

## What we will NOT do

- Rebuild the Next.js app in React Native (spec Part 2: "Do not rebuild the
  Next.js application into React Native").
- Use Expo Push Service as a delivery provider.
- Mix a second notification SDK (e.g. expo-notifications FCM) with React Native
  Firebase — **one** FCM handler path only.
- Ship mobile code that claims device delivery before a real Firebase project,
  APNs key, and physical-device tests exist.

## Open external prerequisites (not code)

Firebase project + Android/iOS apps, `google-services.json`, GoogleService-Info
plist, APNs `p8` key (Key ID / Team ID), Apple Developer account, and physical
devices. These block verification, not repository work. See
`docs/deployment/ANDROID_IOS_PUSH_SETUP.md`.
