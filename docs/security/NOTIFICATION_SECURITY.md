# NOTIFICATION SECURITY — Getnayi

## Notification System

The notification system consists of:
1. In-app notifications stored in a `Notification` table
2. Push notifications via Web Push (VAPID)
3. Service worker for push delivery

## Security Controls

### Authentication
- `/api/push/subscribe` requires authenticated user
- Subscription stored under `auth.uid()`
- No user can subscribe another user
- `/api/push/unsubscribe` requires authenticated user

### Push Subscription Validation
**Status: PARTIALLY VALIDATED**

Current checks in `src/app/api/push/subscribe/route.ts`:
- Rate limit: 20 requests per 60 seconds per IP
- Auth required: `supabase.auth.getUser()`
- Field presence: endpoint, p256dh, auth
- Endpoint length: max 2048 chars

**Missing validation:**
- URL syntax validation (no `new URL(endpoint)` check)
- HTTPS scheme enforcement (endpoints must be https:// for push)
- p256dh/auth base64url format validation
- No origin check on endpoint URL (must match app origin)
- No validation of subscription expiration

### Push Notification Storage
- `upsert_push_subscription` RPC stores subscription
- `get_my_notification_preferences` / `set_my_notification_preferences` for prefs
- RLS policy: user can only access their own subscriptions

### VAPID Security
- Public key: `NEXT_PUBLIC_VAPID_PUBLIC_KEY` — safe to expose
- Private key: `VAPID_PRIVATE_KEY` — env var, server-side only
- Subject: `VAPID_SUBJECT` — typically `mailto:` URL

### Notification Content Security
- Notifications deep-link to authorized routes
- Lock-screen notifications should not expose private data
- Service worker validates push events before display

## Vulnerabilities

### 1. Push Subscription Endpoint Not Validated
- Endpoint URL is stored as-is from client
- No URL parsing or scheme enforcement
- Could potentially store malformed URLs
- **Risk: LOW** — RPC likely validates, but API route should too

### 2. Key Format Not Validated
- p256dh and auth are stored without base64url validation
- Could reject valid subscriptions if format wrong
- **Risk: LOW** — client-side validation by browser

## Notification Privacy

- In-app notification records are private to the user
- Push payloads use minimal notification data (title, body, url)
- No private data in push payload beyond what the user owns
- Notification center respects user privacy settings

## Test Coverage Needed

1. Unauthenticated subscription attempt (should 401)
2. Cross-user subscription attempt (should fail)
3. Malformed endpoint (non-URL string)
4. Non-HTTPS endpoint (should reject)
5. Excessively long endpoint (already handled)
6. Missing fields (already handled)
7. Subscription deduplication
8. Notification preference updates
9. Notification center read/unread state
