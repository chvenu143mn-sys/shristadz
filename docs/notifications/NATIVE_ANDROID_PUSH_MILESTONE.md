# Getnayi — Native Android Push Milestone (2026-11-01, re-verified 2026-11-14)

**Status of this record:** this is a milestone report, not an implementation
plan (no step-by-step rebuild instructions). It is also **not yet committed**:
`apps/mobile/` and the admin console pages live in the working tree as
untracked files. Until they are committed, treat the build as unreproducible
from git. The unified notification engine this milestone extends is documented
in `docs/notifications/ARCHITECTURE.md` (pipeline, ledger, state machine) and
`DATA_MODEL.md` (schema/RPCs); read those for the "one authoritative source"
mechanics.

**Honest framing:** the native **app** exists and can register devices, and
the FCM adapter is implemented — but the adapter is **dormant** (no Firebase
project / service account configured; `providers/fcm.ts` is a no-op in
production). **No real-user-visible FCM delivery has been verified end-to-end.**
The table below is the device-side/registration evidence, not proof that
production FCM delivery works.

## End-to-end verification (as of 2026-11-01; machine-local)

| # | Step | Evidence |
|---|---|---|
| 1 | Android app built from source | APK 157.7 MB, compileSdk 36, minSdk 24 |
| 2 | Installed on physical device (Redmi, Android 16) | `adb install` → Success |
| 3 | Supabase sign-in on device | session established |
| 4 | Device registered | `device_registrations`: ANDROID / fcm / active / user `venu` (via `upsert_device_registration`) |
| 5 | Notification permission | `POST_NOTIFICATIONS: granted=true` |
| 6 | Server FCM config check | `notification_configuration_health`: `nativeFcm.healthy=true` (**DB switch only** — proves `fcm_enabled` + non-empty `fcm_project_id`; the private key lives in Edge Function secrets and is not observable from SQL) |
| 7 | Draft sent (foreground) | ledger row `ACCEPTED` / `provider_status 200`; notification seen on phone |
| 8 | Push sent (app killed) | app force-stopped → FCM 200 → OS `StatusBarNotification(pkg=com.getnayi.app)` present |

Caveats: step 3 "session established" is a device-side observation; steps 7–8
are artificial/registration-level and do not imply production FCM delivery.

## What was built

### `apps/mobile/` (Expo SDK 56 / RN 0.85.3 / TypeScript)
- `src/features/notifications/` — types (mirror of backend contract), device
  registration RPCs (`upsert_device_registration`, `revoke_device_registration`,
  `revoke_all_device_registrations`), FCM lifecycle, deep-link routing,
  preferences, center client
- `src/lib/` — supabase client + env
- `App.tsx` — scaffold with sign-in + registration + foreground display
- `index.js` — **background message handler** (headless local presentation via
  expo-notifications fallback channel)
- `app.config.ts` — Firebase plugin auto-enabled when `google-services.json` exists
- Tests: 15 pass in the two named suites (10 types + 5 deep-link), typecheck clean

### Admin console (in `apps/admin`)
- `GET /api/notifications/{overview,devices,queue}` + three pages (Overview /
  Native Devices / Delivery Queue) wired into the sidebar + rate-limit registry
- Type files updated in both apps (byte-identical; the lib-fork gate covers
  `src/lib/` modules — byte-identity of `database.types.ts` copies is enforced
  by the same gate)

### Environment (this machine)
- Android SDK assembled (platform 36, build-tools 35.0.0/35.0.1/36.0.0,
  NDK 27.1, adb, CMake 3.22.1), JDK 21 (Temurin), Gradle 8.14.3 wrapper
  (machine-local; see `ANDROID_IOS_PUSH_SETUP.md` for a fresh machine)

## Still open / honest caveats

- **iOS** — intentionally skipped; enabling requires Apple developer account,
  APNs `.p8` key, Firebase iOS app, and an iOS build (see
  `docs/deployment/ANDROID_IOS_PUSH_SETUP.md`).
- **FCM delivery unverified end-to-end** — no Firebase project/service account
  yet; `last_provider_ok_at` on the device row is still null (the ledger is
  the delivery source of truth, and this touch column is a follow-up).
- **Background handler** uses expo-notifications' fallback channel when the app
  is killed; a dedicated channel id in the headless path is a small polish.
- **Nothing committed (Part 24 respected):** `apps/mobile/` and the admin
  console live in the working tree as untracked/new files. Until committed,
  the milestone is not reproducible from the repo.

## Runbook reminders

- Start the dev server with Supabase env:
  `apps/mobile/start-metro.cmd` (reads `.env.local`)
- Relaunch app: `adb shell am start -n com.getnayi.app/expo.modules.devlauncher.launcher.DevLauncherActivity -d "exp://localhost:8081"`
- Rebuild APK: `cd apps/mobile/android && gradlew.bat assembleDebug` (Windows: use `gradlew.bat`)

Last reviewed: 2026-11-14.
