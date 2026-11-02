# Getnayi Mobile (Expo / React Native)

Native Android + iOS client foundation for Getnayi. Connects to the **same**
Supabase notification engine as the web PWA — no second notification system.

## Status

| Area | State |
|---|---|
| Project scaffold (Expo SDK 56, TS) | ✅ repository code written |
| Supabase session client | ✅ code written |
| Device registration RPCs | ✅ code written (`upsert_device_registration`, `revoke_*`) |
| FCM token lifecycle | ✅ code written (permission, token, refresh, delete) |
| Foreground message handling | ✅ code written (local rendering from data-only payload) |
| Background message handler | ⚠️ scaffolded (native local presentation still needs device verification) |
| Tap / deep-link routing | ✅ code written (route map, path-prefix matching) |
| Notification center client | ✅ code written (mirrors web `get_notifications_page` + mark-read) |
| Preferences client | ✅ code written (mirrors web RPCs) |
| **Build + physical-device verification** | ❌ **blocked: no Firebase project, APNs key, or devices yet** |

No claim of working native delivery is made until the external setup below is
complete and real-device tests pass (spec Parts 21 / 25 / 26).

## Run

```bash
cd apps/mobile
npm install
# env (public client keys only):
#   EXPO_PUBLIC_SUPABASE_URL
#   EXPO_PUBLIC_SUPABASE_ANON_KEY
npx expo run:android   # development build (Expo Go will NOT work: RNFirebase needs native code)
npx expo run:ios
```

`npx expo prebuild` generates `android/` and `ios/` — make sure
`android/google-services.json` and `ios/GoogleService-Info.plist` are in place
first (see setup doc).

## Module layout

- `src/lib/env.ts` — env access (EXPO_PUBLIC_*, no secrets)
- `src/lib/supabase.ts` — shared Supabase client
- `src/features/notifications/types.ts` — mirror of backend contract (types, FCM payload, device input)
- `src/features/notifications/deviceRegistration.ts` — RPC wrappers
- `src/features/notifications/messaging.ts` — FCM lifecycle + local notifications
- `src/features/notifications/deepLink.ts` — route resolution (never trusts a payload URL)
- `src/features/notifications/preferences.ts` — preference RPCs + quiet-hours wrappers (`getQuietHours`/`setQuietHours`, mirroring web settings)
- `src/features/notifications/notificationCenter.ts` — feed + mark-read
- `index.js` — entry point with background message handler
- `App.tsx` — minimal wiring/example (not the full app)

## Contract notes

- The server sends **data-only** FCM messages (`schemaVersion: "1"`): the OS
  shows nothing; the client must render the local notification. This prevents
  double display.
- Device RPCs derive the user from `auth.uid()` server-side — the client
  never supplies a user id.
- Raw tokens never leave server storage; they are not logged client-side.
