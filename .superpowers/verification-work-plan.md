# Identity Verification SP2 - Implementation Work Plan

## Bugs to Fix

### 1. Migration type constraint bug
- File: `supabase/migrations/202610290002_identity_verification.sql` line 33
- Bug: `check (type in ('IDENTITY'))` but RPCs accept `'BUSINESS'` and have BRAND logic for it
- Fix: Change to `check (type in ('IDENTITY','BUSINESS'))`

### 2. get_deals SQL bug
- Files: `202610020001_deals.sql` line 98, `20261005_deals_sql_hardening.sql` line 52
- Bug: Returns `u."isVerified"` (User's personal flag) as `brand_verified`
- Fix: Join `BrandProfile` and return `bp."isBrandVerified"` as `brand_verified`
- New migration needed

### 3. get_user_profile SQL bug
- File: `202608200004_settings_privacy_video.sql` line 685, `202609060002_private_profile_gate.sql` line 175
- Bug: `brandProfile` JSON doesn't include `isBrandVerified`
- Fix: Add `bp."isBrandVerified"` to the `v_brand` jsonb_build_object
- New migration needed

### 4. apiBrandCard mapper bug
- File: `src/features/feed/mappers.ts` line 195
- Bug: Uses `!!raw.isVerified` instead of `profile?.isBrandVerified`
- Fix: Use brand profile's `isBrandVerified`

### 5. RawBrandProfile type missing field
- File: `src/features/feed/mappers.ts` line 24
- Bug: `RawBrandProfile` type doesn't include `isBrandVerified`
- Fix: Add the field

### 6. Deals detail API route bug
- File: `src/app/api/deals/[id]/route.ts` line 24, 71
- Bug: Selects `brand:User(isVerified)` instead of joining BrandProfile for `isBrandVerified`
- Fix: Also select BrandProfile for brand verification

## New Files to Create

### User-facing UI (main app)
- `src/app/(main)/settings/verification/page.tsx` — verification dashboard
- `src/app/(main)/settings/verification/submit-form.tsx` — submit form (upload evidence)
- `src/app/api/me/verification/route.ts` — API: list verification requests
- `src/app/api/me/verification/submit/route.ts` — API: submit verification request
- `src/app/api/me/verification/[id]/evidence/route.ts` — API: signed URL for evidence

### Admin panel UI
- `apps/admin/src/app/(panel)/verification/page.tsx` — verification requests list
- `apps/admin/src/app/(panel)/verification/requests/page.tsx` — requests with filters
- `apps/admin/src/app/(panel)/verification/[id]/page.tsx` — request detail + review
- `apps/admin/src/app/api/verification/route.ts` — API: list + review requests
- `apps/admin/src/app/api/verification/[id]/evidence/route.ts` — API: signed URL for evidence

### Admin sidebar
- Add "Verification" entry to `AdminSidebar.tsx`

## Type File Sync (lib-fork gate)
- Both `src/types/database.types.ts` and `apps/admin/src/types/database.types.ts` must stay byte-identical

## Verification Gates (run in order)
1. typecheck
2. lint
3. verify:css
4. verify:lib-fork
5. verify:illustrations
6. test:visual
7. build (in temp copy)
