# Device Registration Security

## Model

- `device_registrations` — native FCM devices, **separate** from browser `push_subscriptions`.
- Columns: platform (ANDROID/IOS), provider (fcm), token (raw, server-only), token_hash (SHA-256 for uniqueness/identity), permission_state, status, last_token_refresh_at, last_seen_at, last_provider_error, revoked_at.

## Access control

- Row-level security enabled; a **RESTRICTIVE deny-all** policy blocks anon/authenticated from the table.
- Every client mutation goes through SECURITY DEFINER RPCs that derive the user from `auth.uid()`:
  - `upsert_device_registration` (register/refresh)
  - `revoke_device_registration(token)` (single device)
  - `revoke_all_device_registrations()` (logout / account switch)
  - `mark_device_registration_expired(token_hash)` (provider-gone; service_role only)
- A client-supplied user id is never trusted.

## Token handling

- Raw tokens are never returned to clients; admin views show only truncated hashes.
- Revocation blanks the raw token (keeps the hash) — `device_registrations_token_len` allows the empty-string case.
- Idempotency: unique `(user_id, token_hash)` — re-registering refreshes one row.

## Native lifecycle

- Initial registration, refresh (on token change), logout revoke-all, account switch, reinstall (new installation_id → new row), permission changes stored.
- Provider errors (404/410) mark the device expired via `mark_device_registration_expired`.

## Abuse

- Per-user device ownership enforced by RPC; rate limits apply at API layer; broadcast/test sends are admin-only.
