# PLAYWRIGHT TEST PLAN - Getnayi

## Current Infrastructure

- Framework: Playwright 1.x
- Test dir: tests/e2e/ (5 specs, 21 tests, chromium only)
- No mobile e2e, no admin tests
- Auth: loginAsFreshUser creates real Supabase users via service-role
- Web server: auto-spawns npm run dev on port 3000

## New Test Suites to Create

### 1. admin-auth.spec.ts (P0 CRITICAL)
- Unauthenticated admin page returns 404
- Invalid gate cookie returns 404
- Valid gate + no session redirects to /login
- Deep link to protected admin pages (404 without gate)

### 2. admin-redirect.spec.ts (P0 CRITICAL)
- /admin redirects or 404s (should NOT be 404 forever)
- Query params preserved
- Malformed redirect targets rejected

### 3. auth-rpc.spec.ts (P0 CRITICAL)
- Authenticated route works after get_my_auth_profile RPC is added
- Unauthenticated redirect to login

### 4. push-subscription.spec.ts (P1)
- Requires authentication
- Rejects non-HTTPS endpoints
- Rejects non-URL endpoints
- Rejects malformed keys

### 5. subscription.spec.ts (P1)
- Free user quota enforcement (4/month)
- Webhook amount validation
- Server-side subscription state

### 6. creator-earnings-removed.spec.ts (P1)
- Creator profile has no earnings display
- Admin earnings endpoint returns 404

### 7. referral-persistence.spec.ts (P1)
- Referral code generation still works
- Referral attribution still works

## Commands

```bash
npx playwright test                          # Run all e2e
npx playwright test admin-auth              # Run specific suite
npm run test:visual                          # Visual regression (mobile + desktop)
npm run test                                  # Unit tests (vitest)
npm run typecheck && npm run lint            # Type + lint checks
```

## Test Data Strategy

- Test users: Created via loginAsFreshUser() — real Supabase, auto-deleted
- Test videos: Use test GUIDs or deterministic mock data
- No production data in any test
- Payment tests: Must NOT make real payments — use webhook signature tests with mock payloads
