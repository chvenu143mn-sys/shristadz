# Push Provider Routing

How Getnayi routes one notification to every client device through a single
authoritative engine.

## Principle

There is exactly **one** notification engine (Supabase tables + RPCs + the
`send-push` Edge Function). Providers are transport adapters only — never
independent sources of truth.

```
Notification produced (RPC/trigger)
        │
        ▼
supabase "Notification" row  (canonical record)
        │
        ▼
push_delivery_queue row       (durable job, claimed atomically)
        │
        ▼
send-push Edge Function
        │
        ├──► Web Push (PWA)      via VAPID + push_subscriptions
        ├──► FCM Android          via device_registrations (ANDROID)
        └──► FCM → APNs iOS       via device_registrations (IOS)
```

## Provider selection

The sender resolves the recipient's **active** delivery targets:

| Target | Table | Key fields | Validation |
|---|---|---|---|
| PWA | `push_subscriptions` | endpoint, p256dh, auth | SSRF-hardened endpoint check; VAPID |
| Android app | `device_registrations` | `platform='ANDROID'`, token | `status='active'`, `revoked_at is null` |
| iOS app | `device_registrations` | `platform='IOS'`, token | same + APNs via FCM |

Raw tokens are never exposed to clients; the server hashes them
(`token_hash`) for uniqueness and diagnostics.

## Per-device delivery

Each target gets its own ledger row in `notification_deliveries`:

- one notification → N devices → N delivery rows
- an accepted provider response marks **that row only** accepted
- failures retry per-device; successes are never re-sent because a sibling
  device failed

## FCM vs APNs

- The server talks only to **FCM HTTP v1** (OAuth 2.0 JWT bearer flow).
- For iOS, FCM relays to APNs; Apple-side config (`.p8` key, Team ID, Key ID)
  is done in the Firebase console — never in the app.
- The mobile app uses **React Native Firebase** for FCM token + messages and
  **expo-notifications** for permission and local presentation.

## Quiet / inactive providers

If FCM credentials are absent, the FCM adapter is inert (`notConfigured`):
Web Push keeps working, native delivery is skipped — never an error path that
breaks the PWA.

## See also

- `docs/notifications/ARCHITECTURE.md` — full engine description
- `docs/architecture/NATIVE_MOBILE_STACK_DECISION.md` — why Expo + RNFirebase
- `docs/deployment/ANDROID_IOS_PUSH_SETUP.md` — external Firebase/Apple setup
