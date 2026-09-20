# FEATURE REMOVAL INVENTORY - Creator Earnings & Affiliate Commissions

## Scope

All code, database objects, and UI related to creator earnings and affiliate commissions must be completely removed per explicit requirements.

## A. Creator Earnings - Full Removal List

### Database Objects (REMOVAL TARGETS)
- Table: creator_earnings (202608230002_catalog_earnings_growth.sql)
- Table: creator_100 (202608230002_catalog_earnings_growth.sql)
- RPC: get_creator_earnings_summary (202608230002, fixed 202609160001)
- Earnings-related columns in get_video_analytics RPC output (earningsPaise field)

### Code Files (REMOVAL TARGETS)
- apps/admin/src/app/(panel)/earnings/page.tsx (FULL FILE - admin earnings UI)
- apps/admin/src/app/api/earnings/route.ts (FULL FILE - admin earnings API)
- apps/admin/src/components/admin/AdminSidebar.tsx (line 81 - earnings nav link)
- apps/admin/src/lib/audit.ts (line 70 - "earnings.view" audit type)
- src/app/api/creators/[id]/route.ts (lines 44-50, 56 - earnings fetch + response)
- src/app/(main)/creator/[id]/page.tsx (lines 49-61 - earnings fetch)
- src/app/(main)/creator/[id]/CreatorClient.tsx (lines 17-36, 45, 51, 127-153 - earnings UI)
- src/features/analytics/VideoAnalyticsView.tsx (lines 21, 172 - earningsPaise field + display)
- src/lib/pricing-config.ts (lines 58, 61 - earningsPerThousandClicks)
- src/lib/pricing-types.ts (line 41 - earningsPerThousandClicks type)
- src/app/(main)/settings/billing/BillingClient.tsx (lines 134-138, 459-480 - ROI/earnings calc)

## B. Affiliate Commissions - Full Removal List

### Database Objects (REMOVAL TARGETS)
- Table: affiliate_clicks (NOT in migrations, only referenced in code)

### Code Files (REMOVAL TARGETS)
- src/app/api/r/affiliate/route.ts (FULL FILE - 110 lines, affiliate tracking beacon)
- src/lib/open-store.ts (Full file - 39 lines, beacons to /api/r/affiliate)
- apps/admin/src/app/api/brand-dashboard/route.ts (lines 12-15 - affiliate click query)
- apps/admin/src/app/(panel)/brand-dashboard/page.tsx (line 58 - "view + r/affiliate" source)
- apps/admin/src/app/api/feature-flags/route.ts (line 6 - creator_affiliate flag)
- apps/admin/src/app/(panel)/referrals/page.tsx (INVESTIGATE - may have earnings context)
- apps/admin/src/app/api/referrals/route.ts (INVESTIGATE)

## C. KEEP - Non-Monetary Features

### Product Disclosure Labels (KEEP - transparency, not earnings)
- isAffiliate field on ProductLink/Product types
- AFFILIATE disclosure label: "Affiliate link — the creator may earn a commission"
- detectAffiliate() function for URL parameter detection
- Disclosure options in upload form (SELF_PURCHASED, AFFILIATE, PAID_PARTNERSHIP)

These are PRODUCT DISCOVERY disclosures, not earnings tracking. They inform the viewer about the nature of the link. They do NOT track creator earnings or commissions.

### Account Referral System (KEEP - non-monetary)
- referral_events table (tracks visit/signup/activated events only)
- User.referralCode, User.referredBy, User.referralCount columns
- get_me_data RPC (returns referral code)
- claim_referral RPC (attributes signup to referrer)
- record_referral_visit RPC (logs share link visits)
- src/components/landing/ReferralAutoClaim.tsx (auto-claims referral after signup)
- src/features/auth/AuthShared.tsx (line 18 - calls claim_referral)

These are user-acquisition attribution tools with no monetary/payout component.

## D. Removal Verification Plan

After removal, grep for:
- "creator_earnings" (should have 0 matches)
- "get_creator_earnings_summary" (should have 0 matches)
- "earningsPaise" (should have 0 matches)
- "affiliate_clicks" (should have 0 matches)
- "earningsPerThousandClicks" (should have 0 matches)
- "creator_affiliate" feature flag (should have 0 matches)
- "src/app/api/r/affiliate" (should have 0 matches)
- "open-store" affiliate beacon logic (should be removed)

Retain verification by confirming legitimate disclosure labels and account referral tracking still function.

