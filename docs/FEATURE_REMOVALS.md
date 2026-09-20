# FEATURE REMOVALS — Creator Earnings & Affiliate Commissions

Date: 2026-09-20
Scope: owner-mandated removal of creator-earnings and affiliate-commission systems.

## Removed — Creator Earnings

### Database (migration `202609200002_remove_creator_earnings.sql`, applied)
| Object | Type | Result |
|---|---|---|
| `public.creator_earnings` | table (0 rows) | dropped |
| `public.creator_100` | table (0 rows) | dropped |
| `public.get_creator_earnings_summary(text)` | function | dropped |
| `earningsPaise` output + `creator_earnings` read in `get_video_analytics(text)` | function body | removed (rest preserved verbatim) |

### Code
| File | Change |
|---|---|
| `src/app/api/creators/[id]/route.ts` | removed `get_creator_earnings_summary` call + `earnings` response field |
| `src/app/(main)/creator/[id]/page.tsx` | removed earnings fetch + prop |
| `src/app/(main)/creator/[id]/CreatorClient.tsx` | removed `EarningsSummary` type + "Your impact" UI |
| `src/features/analytics/VideoAnalyticsView.tsx` | removed `earningsPaise` field + `formatINR` + "earned" copy |
| `src/lib/pricing-config.ts`, `src/lib/pricing-types.ts` | removed `RoiConfig` / `SAMPLE_ROI` / `earningsPerThousandClicks` |
| `src/app/(main)/settings/billing/BillingClient.tsx` | removed "Estimated monthly earnings" ROI section |
| `src/features/settings/settings.css` | removed dead `.st-roi*` classes |
| `apps/admin/src/app/(panel)/earnings/page.tsx` | **deleted** |
| `apps/admin/src/app/api/earnings/route.ts` | **deleted** |
| `apps/admin/src/components/admin/AdminSidebar.tsx` | removed Earnings link + `Wallet` import |
| `apps/admin/src/lib/audit.ts` | removed `earnings.view` audit action |
| `apps/admin/src/app/(panel)/pricing/page.tsx` | removed "Earnings illustration" editor |
| `src/lib/account-purge.ts`, `src/lib/events-validate.ts` | corrected comments referencing the ledger |

## Removed — Affiliate Commission Tracking

| Object | Type | Result |
|---|---|---|
| `src/app/api/r/affiliate/route.ts` | route (GET+POST beacon) | **deleted** |
| affiliate beacon in `src/lib/open-store.ts` | click tracking POST | removed (store-open preserved) |
| `affiliate_clicks` insert | code path | gone with the route |
| `creator_affiliate` | admin feature flag | removed from `apps/admin/src/app/api/feature-flags/route.ts` |
| `affiliate_click` query in `apps/admin/src/app/api/brand-dashboard/route.ts` | admin read | removed (views-only now) |
| "affiliate clicks / r/affiliate" copy in brand-dashboard page | admin UI | removed |

Note: `affiliate_clicks` was never a real table in the live DB (the route used a
`referral_events` fallback), so there was no table to drop.

## Retained (deliberately — NOT earnings/commission)

| Object | Why retained |
|---|---|
| `ProductLink.isAffiliate` + `AFFILIATE` disclosure label | Product-discovery disclosure ("may earn a commission"), shown to viewers. Not a tracking or revenue system. |
| `detectAffiliate()` in `src/lib/product-url.ts` | Feeds the disclosure label |
| Upload disclosure option "Affiliate link" | Video metadata disclosure |
| `referral_events` table + `claim_referral` / `record_referral_visit` / `get_me_data` | Non-monetary account attribution; no payouts, no balances |
| `User.referralCode` / `referredBy` / `referralCount` | Referral attribution |
| Admin `/referrals` page + API | Account-attribution reporting only |
| `reserve_video_upload` / `release_video_upload` / upload quotas | Subscription entitlements, unrelated |

## Verification

- `grep` for `get_creator_earnings_summary|creator_earnings|creator_100|affiliate_clicks|creator_affiliate|EarningsSummary|earningsPaise|earningsPerThousandClicks` across `src/` + `apps/admin/src/` → **0 matches**
- Live DB: `creator_earnings` and `creator_100` absent; `get_creator_earnings_summary` absent
- `get_video_analytics` definition contains neither `earningsPaise` nor `creator_earnings`
- Production build route table no longer lists `/api/r/affiliate`
- Playwright `tests/e2e/audit-guards.spec.ts` — 4/4 pass (see TEST_RESULTS.md)

## No callable creator-earning / affiliate-commission path remains

All routes, RPCs, tables, UI, flags, and audit actions for the two systems are gone.
The only surviving "affiliate" references are viewer-facing disclosure labels and the
non-monetary referral attribution system, both intentionally retained.
