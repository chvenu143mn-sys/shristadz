# FCM Credential Management

## Credentials

- Service-account JSON **never** enters the repo, client bundles, logs, or screenshots.
- It lives as a Supabase Edge Function secret:
  - `FCM_SERVICE_ACCOUNT_JSON` (full JSON blob) or discrete `FCM_PROJECT_ID` / `FCM_CLIENT_EMAIL` / `FCM_PRIVATE_KEY`.
- Non-secret switches in `app_setting`: `fcm_enabled` (must be `true`) and `fcm_project_id` (health marker).

## Sender

- FCM HTTP v1 only, from the trusted server (`supabase/functions/send-push/providers/fcm.ts`).
- OAuth 2.0: mints short-lived access tokens by signing a JWT (RS256, WebCrypto) and exchanges it at `oauth2.googleapis.com/token`; cached in module scope until near expiry. No long-lived hardcoded token.
- When credentials are missing, the adapter returns `notConfigured` — native delivery is skipped, Web Push is unaffected (fail-closed, never a throw).

## Health

- `notification_configuration_health()` reports booleans only (`fcm_enabled`, project configured, web push flags) — never secrets.
- Admin overview page surfaces "FCM configured/enabled".

## Rotation

- To rotate: replace the service-account secret (and the Firebase service account's key) in Supabase, then re-run the health check; old tokens expire within an hour.
- APNs `.p8` (iOS) is uploaded in the Firebase console only — never in code.
