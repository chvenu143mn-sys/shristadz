# DATABASE INVENTORY — Getnayi

## Migration Files

94 migration files in `supabase/migrations/`. Listed chronologically:

| # | Migration | Key Objects |
|---|---|---|
| 1 | 202608070001_add_scaling_indexes.sql | Performance indexes |
| 2 | 202608090001_moderation_hardening.sql | Moderation, block_user |
| 3 | 202608090002_webhook_events.sql | Webhook event recording |
| 4 | 2026-08-10-fix-feed-rpc-security.sql | Feed RPC security |
| 5-14 | 202608150001-0010_* | Legal schema, RLS, RPCs, seeds, hardening |
| 15 | 202608160001_push_notifications.sql | Push notification system |
| 16 | 202608160002_push_notifications_service_role.sql | Service role grants |
| 17 | 202608160100_push_subscriptions_rls.sql | Push subscription RLS |
| 18 | 202608200001_commerce_verdict_disclosure.sql | Commerce, verdict, disclosure fields |
| 19 | 202608200002_security_hardening.sql | block_user, is_user_blocked, etc. |
| 20 | 202608200003_admin_mfa.sql | TOTP columns on User |
| 21 | 202608200004_settings_privacy_video.sql | Settings, privacy, video metadata |
| 22 | 202608200005_security_event_types.sql | Security event types |
| 23 | 202608230001_intent_graph_measurement.sql | Interaction events, measurement |
| 24 | 202608230002_catalog_earnings_growth.sql | **creator_earnings table**, **get_creator_earnings_summary**, **get_brand_dashboard**, Product catalog, referral_events |
| 25 | 202608230003_publish_video_beauty.sql | Publish video |
| 26 | 202608230004_search_beauty_filters.sql | Search filters |
| 27 | 202608230005_referral_program.sql | get_me_data, claim_referral, record_referral_visit |
| 28-34 | 20260829* | Security/RL fixes (is_admin recursion, toggle_save, etc.) |
| 35 | 202608300001_csp_reports.sql | CSP reporting |
| 36 | 202608300001_notification_system_rebuild.sql | Notification rebuild |
| 37 | 202608300002_mfa_recovery_codes.sql | MFA recovery |
| 38 | 202608300003_user_soft_delete.sql | Soft delete |
| 39 | 20260831040000_account_lifecycle_consolidated.sql | Account lifecycle |
| 40-42 | 2026083105-07_* | Products, pricing, visibility, clicks |
| 43 | 202609020001_share_count_rpc.sql | increment_share_count |
| 44 | 202609020002_notifications_feed_rpc.sql | get_notifications_feed |
| 45 | 202609050001_metrics_snapshot_cron.sql | Metrics cron |
| 46-76 | 20260905100100-1518_* | GF/H series fixes (engagement, push, cleanup, etc.) |
| 77 | 202609060001_report_admin_fields.sql | Report moderation |
| 78 | 202609060002_private_profile_gate.sql | Private profile |
| 79-82 | 20260908110000-120000_* | Video analytics RPCs, realtime tables |
| 83 | 20260913120000_product_questions.sql | Product Q&A |
| 84-86 | 2026091314-16_* | Commerce event attribution, reports, widen checks |
| 87-89 | 20260914100000-100200_* | Video captions |
| 90 | 202609160001_tier0_security_fixes.sql | **DROPPED get_brand_dashboard**, revoked increment_views_batch from anon, fixed get_creator_earnings_summary ownership |
| 91 | 202609160002_tier1_subscription_foundation.sql | Subscription tables, audit trail |
| 92 | 202609160003_tier2_plan_transitions.sql | **apply_plan_event RPC** |
| 93 | 202609160004_subscription_reconciliation.sql | Reconciliation |
| 94 | (latest) | Subscription reconciliation |

## Tables Requiring Removal (Creator Earnings & Affiliate)

### `creator_earnings` Table
- **File**: `202608230002_catalog_earnings_growth.sql` (lines 54-71)
- **Columns**: id, creator_id, video_id, product_link_id, event_type (store_click, product_open, bonus, payout), amount_paise, status (PENDING/CONFIRMED/PAID/REVERSED), meta, created_at
- **RLS**: Enabled — `creator_earnings_deny_public` policy (FOR ALL USING (false))
- **Used by**: `get_creator_earnings_summary` RPC, admin `/api/earnings` route, creator profile page

### `creator_100` Table
- **File**: `202608230002_catalog_earnings_growth.sql` (lines 151-163)
- **Columns**: user_id, rank, joinedAt
- **RLS**: Enabled — public SELECT, admin-only all
- **Used by**: `get_creator_earnings_summary` RPC (isCreator100 check)

### `affiliate_clicks` Table
- **File**: Referenced in `src/app/api/r/affiliate/route.ts` (line 16)
- **Status**: NOT found in any migration — the code uses fallback to `referral_events` when this table doesn't exist
- **Action**: Remove the table reference from code

### `get_creator_earnings_summary` RPC
- **File**: `202608230002_catalog_earnings_growth.sql` (lines 302-353), ownership fixed in `202609160001_tier0_security_fixes.sql`
- **Security**: Security Definer, STABLE
- **Called from**: `src/app/api/creators/[id]/route.ts` (when isSelf), `src/app/(main)/creator/[id]/page.tsx`

### `get_brand_dashboard` RPC
- **Original definition**: `202608230002_catalog_earnings_growth.sql` (lines 357-404)
- **Dropped in**: `202609160001_tier0_security_fixes.sql` (lines 100-103)
- **Note**: `apps/admin/src/app/api/brand-dashboard/route.ts` does NOT call this RPC — it queries `ProductLink` and `referral_events` directly. The page will still work but has affiliate tracking context.

## Tables to KEEP (Non-Earnings/Non-Affiliate)

### `referral_events` Table
- **File**: `202608230002_catalog_earnings_growth.sql` (lines 79-93)
- **Columns**: id, referrer_id, referred_id, ref_code, event_type (visit, signup, activated), created_at
- **Status**: Non-monetary referral tracking. KEEP — does not involve payouts or earnings.
- **Note**: The `affiliate_click` event type was used by the affiliate tracking code in `/api/r/affiliate/route.ts`. After removing affiliate click tracking, the `referral_events` table and `claim_referral`/`record_referral_visit` RPCs remain for account attribution.

### User Referral Columns
- `User.referralCode` — unique referral code for the user
- `User.referredBy` — who referred this user
- `User.referralCount` — count of users this user has referred
- **Status**: KEEP — used by account attribution, not earnings

### `Product`, `ProductLink`
- Normalized product catalog and video-product links
- **Status**: KEEP — core product discovery

### `Notification`, `push_subscriptions`
- **Status**: KEEP — notification system

### `Subscription`, `subscription_audit`
- **Status**: KEEP — subscription management

### `saved_product_alerts`
- **Status**: KEEP — price drop alerts (feature to be implemented)

### `product_questions`
- **Status**: KEEP — product Q&A (feature to be implemented)

### `VideoUpload`
- **Status**: KEEP — upload session tracking

### `BrandProfile`, `brand_pilots`, `brand_pilot_products`
- **Status**: KEEP — brand management (brand_pilots is part of research phase)

## Missing RPCs (Confirmed Not in Migrations)

1. **`get_my_auth_profile`** — Called in `src/lib/session.ts` and `apps/admin/src/lib/session.ts` but NOT defined in any migration. Returns: id, email, name, username, image, isVerified, role, isAdmin. Likely exists in live DB but not version-controlled.

2. **`config_for_plan(razorpay_plan_id text)`** — Called in `src/lib/subscriptions.ts` (line 49) and `src/app/api/webhooks/razorpay/route.ts` (line 68). Returns: { plan, amountPaise, currency }. NOT defined in migrations despite being critical for webhook verification.

3. **`find_user_by_plan_ref(provider_ref text)`** — Called in `src/lib/subscriptions.ts` (line 147). Returns: { user_id, plan, status }. NOT defined in migrations.

## Security-Definer Function Summary

Key functions use `SECURITY DEFINER` with `search_path = 'public'`. All have explicit REVOKE + GRANT to authenticated/service_role (not anon).

| Function | Called From | Security Status |
|---|---|---|
| `get_me_data` | `/api/me` | ✅ OK |
| `claim_referral` | Auth flow | ✅ OK |
| `get_creator_earnings_summary` | Creator profile, analytics | ⚠️ REMOVE |
| `get_brand_dashboard` | DROPPED | ✅ OK (removed) |
| `apply_plan_event` | Razorpay webhook | ✅ OK (in Tier-2 migration) |
| `record_product_click` | `/api/r/affiliate` | ⚠️ REMOVE |
| `toggle_like` | Video like | ✅ OK |
| `toggle_save` | Video save | ✅ OK |
| `add_comment` | Comments | ✅ OK |
| `toggle_follow` | User follow | ✅ OK |
| `reserve_video_upload` | entitlements.ts | ✅ OK |
| `release_video_upload` | entitlements.ts | ✅ OK |
| `create_upload_session` | Upload API | ✅ OK |
| `publish_video` | Video API | ✅ OK |
| `delete_my_video` | Video API | ✅ OK |
| `get_my_video_meta` | Video API | ✅ OK |

## RLS Summary

All tables have `ENABLE ROW LEVEL SECURITY`. Policies are written using `is_admin()` security-definer function (recursion fixed in `20260829102139`). Key patterns:

- Public data: `USING (true)`
- User-owned data: `USING (auth.uid() = user_id)`
- Admin-only: `USING (is_admin())`
- Creator earnings: `USING (false)` — deny all (will be removed)

## Schema Reproducibility

The schema is NOT fully reproducible from migrations alone because `get_my_auth_profile`, `config_for_plan`, and `find_user_by_plan_ref` exist in the live database but are absent from migration files. A fresh `supabase db reset` would result in:
- `getCurrentUser()` returning errors → auth completely broken
- Razorpay webhooks failing → subscriptions not recorded
- Upload quota enforcement failing → unlimited uploads