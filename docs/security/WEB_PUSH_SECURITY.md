# Web Push Security

Existing protection, preserved from the original PWA implementation and hardened (2026-10-31 pass).

## Endpoint validation

- `isSafeInternalRoute` (src/lib/notifications/routes.ts) — same-origin relative path only; rejects absolute URLs, protocol-relative `//evil.com`, backslashes, control chars, `..`.
- `ALLOWED_ROUTE_PREFIXES` — trailing-slash prefixes are boundary matches (`/video/` ≠ `/video-evil`).
- Edge allowlist copy in `supabase/functions/send-push/urls.ts` checked by `edge-mirror.test.ts` (drift gate).

## VAPID

- Public/private key pair from `app_setting` (or env fallback). The private key never leaves the server.
- Subscriptions store endpoint/p256dh/auth; device rows only keep what delivery needs.

## SSRF / abuse

- The sender only POSTs to endpoints that matched the allowlist; adversarial tests (`push-endpoint-adversarial.test.ts`) pin IP-literal, credential, scheme, and length refusals.
- `expire_stale_push_queue` and `mark_push_subscription_expired` clean stale/expired subscriptions.

## Rotation

- Controlled VAPID rotation is supported (new public key advertised); old subscriptions are cleaned by the expiry sweep.
- The `101`/`404`/`410` provider permanent-expiry statuses mark a subscription dead — transient failures do not.
