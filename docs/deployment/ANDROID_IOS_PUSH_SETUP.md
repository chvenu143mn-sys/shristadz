# Android / iOS Push Setup (FCM + APNs)

This is the **external configuration checklist** for enabling native push on
the Getnayi mobile app (`apps/mobile`). It is not yet complete — no Firebase
project or Apple credentials exist, and no native build or device test has
run. Do not treat native delivery as working until every step below is done
and verified on physical devices.

> Repo work that does not require these credentials is complete (ADR, mobile
> scaffold, integration modules). This document records exactly what remains.

---

## 1. Firebase

- [ ] Create a Firebase project (or reuse a suitable existing one).
- [ ] Register the **Android app**: package `com.getnayi.app`.
- [ ] Register the **iOS app**: bundle `com.getnayi.app`.
- [ ] Enable **Cloud Messaging (FCM)** for both apps.
- [ ] Download `google-services.json` (Android) → place at
      `apps/mobile/android/google-services.json`.
- [ ] Download `GoogleService-Info.plist` (iOS) → place at
      `apps/mobile/ios/GoogleService-Info.plist`.
- [ ] Create a **least-privilege service account** with only the FCM send
      role (`roles/firebase.messaging` send permission) → download its JSON.
      This is the **server-side secret**; it goes into the Supabase Edge
      Function secrets (`FCM_SERVICE_ACCOUNT_JSON` or
      `FCM_PROJECT_ID` / `FCM_CLIENT_EMAIL` / `FCM_PRIVATE_KEY`), **never**
      into the repo, the app, or logs.

## 2. Apple (APNs)

- [ ] Apple Developer account with the Getnayi app identifier `com.getnayi.app`.
- [ ] Enable **Push Notifications** capability + APNs entitlement.
- [ ] Create an **APNs Authentication Key** (`.p8`) in the Apple Developer
      portal. Record:
      - Key ID (10-char string)
      - Team ID
      - The `.p8` file itself (never commit it)
- [ ] In Firebase Console → iOS app → Cloud Messaging: upload the `.p8` key
      and fill Key ID + Team ID.
- [ ] Signing/provisioning: development + distribution profiles; ensure
      `aps-environment` entitlement matches (development vs production).

## 3. Build configuration

- [ ] `npx expo prebuild` to generate `android/` and `ios/`.
- [ ] Place `google-services.json` / `GoogleService-Info.plist` as above.
- [ ] Create an `eas.json` with development/preview/production profiles; set
      the EAS `projectId` in `app.json` → `extra.eas.projectId`.
- [ ] First **development build** on an Android device and an iPhone.
- [ ] Configure Firebase **Android notification icon** (drawable) and channel
      defaults; install the app's notification channel `default`.

## 4. iOS details

- [ ] `requestPermission()` flow must be triggered **contextually after
      engagement**, not at startup (mirrors the PWA's engagement gate).
- [ ] Foreground messages: our server sends data-only payloads, so the client
      presents a local notification (implemented in `messaging.ts`);
      verify no double display.
- [ ] Cold-start / terminated state: verify `notificationResponse` handling
      routes to the correct screen via `deepLink.ts`.

## 5. Android details

- [ ] Android 13+ runtime notification permission prompt (deferred, contextual).
- [ ] Notification channels with correct importance; Doze/standby behavior.
- [ ] Killed-app tap handling.

## 6. Server-side enabling

- [ ] Set the Supabase Edge Function secrets (`FCM_SERVICE_ACCOUNT_JSON` or
      the three discrete vars) so `isFcmConfigured()` returns true.
- [ ] `app_setting.fcm_enabled = 'true'` (both this and the credentials are
      required; the sender stays inert until then).
- [ ] Confirm `send-push` now dispatches to `device_registrations` rows and
      records per-device outcomes in `notification_deliveries`.

## 7. Physical-device verification (mandatory before claims)

- [ ] Android: register → receive data message in foreground, background,
      and killed states → tap opens the right screen.
- [ ] iOS: register (APNs via FCM) → same matrix → verify `apns-push-type:
      background` + local presentation.
- [ ] Token refresh after reinstall; revoke on logout; account switch.

---

## Files that must remain secret

- Firebase service-account JSON (server-side only)
- APNs `.p8` key
- Apple signing keys / profiles

These never enter the repository, `app.json`, client bundles, or logs.
