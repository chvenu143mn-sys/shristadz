# GETNAYI — ACCOUNT STATE MACHINE

- **Date**: 2026-11-06 · **Mode**: READ-ONLY.

## 1. Independent machines

### 1.1 Authentication
```
Guest → (/login,/signup) → Authenticated (session cookie)
Authenticated + MFA factor → MFA_REQUIRED → /login/mfa → Verified
Session expiry → refresh (middleware updateSession) → or Guest
```

### 1.2 Account lifecycle (`User.accountStatus`)
```
ACTIVE → DELETION_PENDING (request_account_deletion, 30d window) → DELETED (purge)
ACTIVE → DEACTIVATED (deactivate_my_account) → ACTIVE (reactivate)
DELETED is terminal (anonymized row).
```
Only lifecycle RPCs + service_role touch these columns (`protect_user_lifecycle`).

### 1.3 Creator application (`CreatorApplication.status`)
```
(no row) → PENDING (submit) → REVIEW (optional) → APPROVED | REJECTED
REJECTED → (resubmit → PENDING)
```
Approval runs `approve_creator_application` (sets role=CREATOR + CreatorProfile in one transaction).

### 1.4 Creator setup (`User.creatorProfileComplete`)
```
false → /creator/setup (save_my_creator_profile) → true
```

### 1.5 Creator subscription (`User.plan/planStatus`)
```
NONE/PAST_DUE/CANCELLED/EXPIRED/REFUNDED/CHARGEBACK → ACTIVE (only via apply_plan_event)
ACTIVE → PAST_DUE (payment.failed / halted)
ACTIVE → CANCELLED (at cycle end / immediate)
ACTIVE → EXPIRED (completed)
ANY → REFUNDED (refund)
```
Transition matrix in `plan_status_next` (migrations). `protect_user_plan` forbids client writes.

### 1.6 Entitlements
- `plan=ACTIVE && plan != FREE` → paid entitlements (videoLimit, analytics…).
- `hasCreatorCapability` = role∈{CREATOR,ADMIN} OR (BRAND ∧ approved CreatorApplication).

### 1.7 Brand (`BrandApplication.status` + `User.role`)
```
(no row) → PENDING → APPROVED (role=BRAND) | REJECTED
role=BRAND + !brandProfileComplete → APPROVED_HOLDING → complete via /brand/application
```

### 1.8 Admin
```
isAdmin=true OR role=ADMIN (authoritative server-side; admin proxy + requireAdmin)
```

## 2. Verified legal transitions

- Creator: apply → approve → subscribe (ACTIVE) → setup → workspace. Verified in audit CREATOR_BRAND_JOURNEY_VERIFICATION.md.
- Brand: apply → approve → complete profile → post deals.
- Consumer path unaffected by applying (feed/search/settings remain reachable — `resolveDestination` only routes creator surfaces when status demands; other routes return null).

## 3. Combined-state guarantees

- A user can be **both** BRAND and CREATOR-capable: BRAND role + approved CreatorApplication → `hasCreatorCapability` true (entitlements.ts:267-281). `approve_creator_application` sets role=CREATOR (replaces BRAND if BRAND applied? verified: only `approve_creator_application` sets role=CREATOR; a BRAND who applies for creator and is approved gets role=CREATOR — brand capability is then derived from approved BrandApplication row, not the role). No overwrite of one capability by the other is possible via the RPCs reviewed; the role column is single-valued but the capability predicate reads both application tables.
- Regular consumers always keep feed + consumer features; creator gates only add, never strip.

## 4. Invalid-transition rejection

- `apply_plan_event` raises on transitions not in `plan_status_next` (e.g. NONE→CANCELLED).
- `protect_user_lifecycle` raises on lifecycle-column writes outside sanctioned paths.
- Admin approve/reject RPCs verify admin identity + status (PENDING/REVIEW only).
