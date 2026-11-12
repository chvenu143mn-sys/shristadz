# GETNAYI — NEXT.JS ROUTE GUARDS

- **Date**: 2026-11-06 · **Mode**: READ-ONLY.

## 1. Guard inventory

### 1.1 Authentication (main app)
- **Middleware** (`src/middleware.ts`, Node runtime): session refresh (`refreshAuthSession` via `updateSession`), `SESSION_MARKER_COOKIE` presence, CORS/origin, maintenance, rate limits, CSP nonce, MFA API gate, markdown rewrite. **Middleware does NOT authorize routes** — it only refreshes session + gates API MFA.
- **Server components**: `enforceFlow()` (`flow/server.ts`) on `(main)` layout, `feed` layout, `/settings/billing`, `/creator/setup`, `/creator/workspace`; `requireAuthOrRedirect()` (`lib/routes.ts`) on settings/profile/saved/upload layouts; `requireAuth()`/`requireAdmin()`/`requireRole()` (`lib/session.ts`) on API routes.
- **Flow gate** `resolveDestination` returns null (stay) or a redirect target; statuses: UNAUTHENTICATED, MFA_REQUIRED, ONBOARDING_COMPLETE, CREATOR_SUBSCRIPTION_REQUIRED, CREATOR_SETUP_REQUIRED, CREATOR_ACTIVE.

### 1.2 Session + MFA
- Password login → session; MFA expiry → `/login/mfa`; verified cookie (`gn_admin_mfa`) for admin.
- Main: `MFA_VERIFIED_COOKIE`/`MFA_NOT_REQUIRED_COOKIE` tickets verified in middleware for API; flow gate checks `readVerifiedMfaSession` for pages.
- Admin: proxy verifies `gn_admin_mfa` HMAC ticket; TOTP required before panel routes.

### 1.3 Email verification
- No hard gate on unverified emails (signup can browse; verify screen is informational; `email_confirmed_at` checked in VerifyEmailGate client-side only). Not a security gate — by design.

### 1.4 Lifecycle
- `purgeIfDue` runs at login; DELETION_PENDING → `/account/pending`; DEACTIVATED → `/account/reactivate`.

### 1.5 Creator guards
- Application: `createApplication` form gated on intent + `!isCreator`; API checks ownership via RPC.
- Approval: `approve_creator_application` admin-only (service_role).
- Subscription: `gateBillingPurchase` on checkout + webhook first activation.
- Setup: `save_my_creator_profile` requires role=CREATOR server-side.
- Capability: `hasCreatorCapability` everywhere upload/workspace appears.

### 1.6 Brand guards
- Application: `brandState` + `/brand/application` view machine; approve RPC admin-only.
- Profile completeness: `brand_profile_complete` RPC gates deal posting.

### 1.7 Admin
- `apps/admin/src/proxy.ts`: gate cookie → session → role (isAdmin/ADMIN) → MFA → idle timeout.
- `requireAdmin()` on admin API routes.

### 1.8 API routes
- All main API routes use `requireAuth()` (fail → 401) or explicit checks; `requireAdmin()` for admin APIs; service-role only in `apps/admin` + webhooks/cron.

### 1.9 Server Actions
- `signInWithPassword`, `signUpWithPassword`, `resetPassword`, `updatePassword`, `verifyLoginOtp`, `signOut`, `saveCreatorProfile`, `claimReferral` — all server-only, validate session/input, use browser client + RPCs.

### 1.10 RLS
- Concrete RLS policies exist (see AUTHORIZATION_MATRIX.md). Main app uses user-scoped RPCs; service-role reserved to server/admin.

### 1.11 Upload/quota
- `gateVideoUpload` (entitlements) checks capability first, then quota; `reserve_video_upload` transactional counter.

### 1.12 Ownership
- RPCs use `auth.uid()`; no client-authored userId accepted.

## 2. Findings

| # | Finding | Severity | Evidence |
|---|---|---|---|
| G1 | Middleware does no page authorization (correct per spec: authoritative checks near data source). | Info | middleware.ts:491-791 |
| G2 | `/feed` guard duplicated outside `(main)` (feed/layout.tsx) — maintainability risk, not a defect. | Low | feed/layout.tsx |
| G3 | Email verification is not a hard gate (informational). Matches product intent; document it. | Info | verify-email/page.tsx |
| G4 | Admin proxy `PUBLIC_PATHS` includes `/auth/callback`; gate still applies to all other routes (404 without ticket). | Info | admin proxy.ts:6, 192-224 |
| G5 | Main `/api/` MFA gate exempts `/api/auth/mfa` + `/api/flow/` (required for challenge/flow). | Info | middleware.ts:630 |
| G6 | `requireAuthOrRedirect` reads `x-pathname` for return URL — lacks `//`-prefix guard? Verified: guarded (routes.ts:47). | Info | routes.ts:46-50 |
| G7 | Admin idle timeout wipes `sb-` cookies + MFA + idle cookie — solid. | OK | admin proxy.ts:300-313 |
| G8 | Session refresh skip window (5 min) is a performance shortcut; correctness unchanged (refresh on expiry). | OK | middleware.ts:46 |
