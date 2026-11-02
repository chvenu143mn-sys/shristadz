# Getnayi — Native Android Push Milestone (2026-11-01)

## What shipped

The unified notification engine now delivers to **Web PWA + native Android**
from one authoritative source. This milestone built the native mobile
foundation and proved the full path on a real device.

## End-to-end verification (all real)

| # | Step | Evidence |
|---|---|---|
| 1 | Android app built from source | APK 157.7 MB, compileSdk 36, minSdk 24 |
| 2 | Installed on physical device (Redmi, Android 16) | `adb install` → Success |
| 3 | Supabase sign-in on device | session established |
| 4 | Device registered | `device_registrations`: ANDROID / fcm / active / user `venu` |
| 5 | Notification permission | `POST_NOTIFICATIONS: granted=true` |
| 6 | Server FCM configured | `notification_configuration_health`: nativeFcm.healthy=true |
| 7 | Push sent (foreground) | ledger: FCM → ACCEPTED → provider_status 200; notification seen on phone |
| 8 | Push sent (app killed) | app force-stopped → FCM 200 → OS `StatusBarNotification(pkg=com.getnayi.app)` present |

## What was built

### `apps/mobile/` (Expo SDK 56 / RN 0.85.3 / TypeScript)
- `src/features/notifications/` — types (mirror of backend contract), device
  registration RPCs, FCM lifecycle, deep-link routing, preferences, center client
- `src/lib/` — supabase client + env
- `App.tsx` — scaffold with sign-in + registration + foreground display
- `index.js` — **background message handler** (headless local presentation)
- `app.config.ts` — Firebase plugin auto-enabled when `google-services.json` exists
- Tests: 11 passing (types + deep-link security cases); typecheck clean

### Admin console (in `apps/admin`)
- `GET /api/notifications/{overview,devices,queue}` + three pages (Overview /
  Native Devices / Delivery Queue) wired into the sidebar + rate-limit registry
- Type files updated in both apps (byte-identical, lib-fork gate green)

### Environment (this machine)
- Android SDK assembled (platform 36, build-tools 35.0.0/35.0.1/36.0.0,
  NDK 27.1, adb, CMake 3.22.1), JDK 21 (Temurin), Gradle 8.14.3 wrapper

## Still open / honest caveats

- **iOS** — intentionally skipped; enabling requires Apple developer account,
  APNs `.p8` key, Firebase iOS app, and an iOS build (see
  `docs/deployment/ANDROID_IOS_PUSH_SETUP.md`).
- **`last_provider_ok_at`** on the device row is still null; the sender path
  is the source of truth for delivery, but this touch column is a follow-up.
- Background handler uses expo-notifications' fallback channel when the app
  is killed; a dedicated channel id in the headless path is a small polish.
- Nothing committed (Part 24 respected): `apps/mobile/` and the admin console
  live in the working tree as untracked/new files.

## Runbook reminders

- Start the dev server with Supabase env:
  `apps/mobile/start-metro.cmd` (reads `.env.local`)
- Relaunch app: `adb shell am start -n com.getnayi.app/expo.modules.devlauncher.launcher.DevLauncherActivity -d "exp://localhost:8081"`
- Rebuild APK: `cd apps/mobile/android && gradlew assembleDebug`
