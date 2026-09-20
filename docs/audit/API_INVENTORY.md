# API INVENTORY — Getnayi

## Overview

| Metric | Count |
|---|---|
| Main app API routes | 58 |
| Admin app API routes | 42 |
| RPC call sites in main app | 64 |
| RPC call sites in admin app | 8 |
| RPCs defined in migrations | 78 |
| RPCs called but NOT defined | 3 |

## Missing RPCs (Critical Finding)

| RPC Name | Severity | Called From | Impact |
|---|---|---|---|
| `get_my_auth_profile` | CRITICAL | `src/lib/session.ts:31,67`, `apps/admin/src/lib/session.ts:75` | All auth crashes |
| `config_for_plan` | HIGH | `src/lib/entitlements.ts:4` | Upload quotas unenforceable |
| `find_user_by_plan_ref` | MEDIUM | `src/app/api/webhooks/razorpay/route.ts:147` | Webhook user resolution fails |

## RPC Call Map (Main App)

### Auth & Session
| File | Line | RPC Called |
|---|---|---|
| `src/lib/session.ts` | 31, 67 | `get_my_auth_profile` (MISSING) |
| `src/lib/entitlements.ts` | 175 | `reserve_video_upload` |
| `src/lib/entitlements.ts` | 186 | `release_video_upload` |

### Feed & Discovery
| File | RPC Called |
|---|---|
| `src/app/api/feed/route.ts` | `get_feed_videos` |
| `src/app/api/categories/route.ts` | `get_categories_with_counts` |
| `src/app/api/creators/route.ts` | `get_creators_data` |
| `src/app/api/creators/[id]/route.ts` | `get_user_profile`, `get_feed_videos`, `get_creator_earnings_summary` |
| `src/app/api/brands/route.ts` | `get_brands_data` |
| `src/app/api/brands/[id]/route.ts` | `get_user_profile`, `get_feed_videos` |
| `src/app/api/search/route.ts` | `search_all`, `record_search_miss` |
| `src/app/api/suggestions/route.ts` | `get_suggestions_data` |
| `src/app/api/trending/route.ts` | `get_trending_data` |
| `src/app/api/weekly/route.ts` | None (direct query) |

### Video
| File | RPC Called |
|---|---|
| `src/app/api/videos/route.ts` | `publish_video` |
| `src/app/api/videos/[id]/route.ts` | `get_video_detail`, `get_my_video_meta`, `delete_my_video` |
| `src/app/api/videos/[id]/like/route.ts` | `toggle_like` |
| `src/app/api/videos/[id]/save/route.ts` | `toggle_save` |
| `src/app/api/videos/[id]/share/route.ts` | `increment_share_count` |
| `src/app/api/videos/[id]/comments/route.ts` | `get_video_detail`, `get_public_video_comments`, `is_user_blocked`, `add_comment` |
| `src/app/api/videos/[id]/comments/[commentId]/route.ts` | `delete_comment` |
| `src/app/api/videos/[id]/watermark/route.ts` | `get_video_detail` |
| `src/app/api/videos/create-upload/route.ts` | `create_upload_session` |
| `src/app/api/creator/videos/[id]/analytics/route.ts` | `get_video_analytics` |

### User / Me
| File | RPC Called |
|---|---|
| `src/app/api/me/route.ts` | `get_me_data` |
| `src/app/api/me/privacy/route.ts` | `get_my_privacy`, `update_my_privacy` |
| `src/app/api/me/export/route.ts` | `get_user_products` |
| `src/app/api/me/videos/route.ts` | `get_my_videos` |
| `src/app/api/users/[id]/route.ts` | `get_user_profile` |
| `src/app/api/users/[id]/follow/route.ts` | `toggle_follow` |
| `src/app/api/users/[id]/followers/route.ts` | `get_followers` |
| `src/app/api/users/[id]/following/route.ts` | `get_following` |
| `src/app/api/users/[id]/liked/route.ts` | `get_public_liked_videos` |
| `src/app/api/users/by-username/[username]/route.ts` | `get_user_profile_by_username` |

### Notifications & Push
| File | RPC Called |
|---|---|
| `src/app/api/notifications/route.ts` | `get_notifications_feed`, `get_notifications_page` |
| `src/app/api/notifications/track/route.ts` | `record_notification_event` |
| `src/app/api/push/subscribe/route.ts` | `upsert_push_subscription` |
| `src/app/api/push/unsubscribe/route.ts` | `revoke_push_subscription` |
| `src/app/api/push/preferences/route.ts` | `get_my_notification_preferences`, `set_my_notification_preferences` |
| `src/app/api/push/vapid-public-key/route.ts` | `get_vapid_public_key` |

### Commerce & Affiliate
| File | RPC Called | Notes |
|---|---|---|
| `src/app/api/r/affiliate/route.ts` | `record_product_click` (via raw cast) | **REMOVAL TARGET** |
| `src/app/api/products/[id]/clicks/route.ts` | None (direct query) | |
| `src/app/api/products/[id]/questions/route.ts` | None (direct query) | |

### Search & Suggestions
| File | RPC Called |
|---|---|
| `src/app/api/waitlist/route.ts` | `join_waitlist` |
| `src/app/api/legal/[slug]/route.ts` | `get_legal_document` |
| `src/app/api/legal/accept/route.ts` | `accept_legal_version` |
| `src/app/api/legal/consent/route.ts` | `withdraw_consent` |
| `src/app/api/legal/status/route.ts` | `get_my_legal_status` |
| `src/app/api/legal/acknowledge/route.ts` | `acknowledge_legal_update` |

### Webhooks & Cron
| File | RPC Called | Notes |
|---|---|---|
| `src/app/api/webhooks/razorpay/route.ts` | `apply_plan_event` (MISSING), `find_user_by_plan_ref` (MISSING) | |
| `src/app/api/webhooks/bunny/route.ts` | None (direct query) | |
| `src/app/api/cron/subscription-reconcile/route.ts` | `subscription_consistency_report`, `reconcile_subscriptions` | Cron-only |

### Analytics & Misc
| File | RPC Called | Notes |
|---|---|---|
| `src/app/api/events/batch/route.ts` | `record_events_batch`, `increment_views_batch` | |
| `src/app/api/products/[id]/dupes/route.ts` | None | |
| `src/app/api/products/check-url/route.ts` | None | |
| `src/app/api/products/upload-image/route.ts` | None | |
| `src/app/api/saved/route.ts` | `get_saved_videos`, `toggle_save` | |

## RPC Definitions Found in Migrations

The following RPCs are defined in migrations (verified):

| RPC | Migration | Security Definer |
|---|---|---|
| `get_me_data` | 202608230005 | Yes |
| `claim_referral` | 202608230005 | Yes |
| `record_referral_visit` | 202608230005 | Yes |
| `get_creator_earnings_summary` | 202608230002 (fixed 202609160001) | Yes |
| `get_brand_dashboard` | 202608230002 (DROPPED 202609160001) | Yes |
| `get_product_catalog_detail` | 202608230002 | Yes |
| `upsert_product_from_link` | 202608230002 | Yes |
| `get_retention_cohorts` | 202608230002 | Yes |
| `get_video_detail` | Multiple | Yes |
| `get_video_social_proof` | 202608230001 | Yes |
| `record_product_click` | 20260831070000 | Yes |
| `toggle_like` | Fixed 202608291029 | Yes |
| `add_comment` | Fixed 202608291029 | Yes |
| `toggle_follow` | Fixed 202608291029 | Yes |
| `toggle_save` | Fixed 202608291032 | Yes |
| `reserve_video_upload` | 20260905101300 | Yes |
| `release_video_upload` | 20260905101300 | Yes |
| `create_upload_session` | 20260905100500 (GF21 idempotency) | Yes |
| `publish_video` | 202608230003, fixed 20260905101503 | Yes |
| `delete_my_video` | 20260905100400 (GF07 Bunny delete) | Yes |
| `get_my_video_meta` | 202608200004 | Yes |
| `record_events_batch` | 202608230001 | Yes |
| `increment_views_batch` | Fixed 202609160001 | Yes (revoked from anon) |
| `increment_share_count` | 202609020001, fixed 20260905101505 (H322) | Yes |
| `get_feed_videos` | Multiple | Yes |
| `search_all` | 202608230004 | Yes |
| `get_categories_with_counts` | 202608200002 | Yes |
| `get_creators_data` | 202608200002 | Yes |
| `get_brands_data` | 202608200002 | Yes |
| `get_products_data` | 20260831060000 (hardened) | Yes |
| `get_product_detail` | Multiple | Yes |
| `get_user_profile` | 202608230002 | Yes |
| `get_user_profile_by_username` | 202608200002 | Yes |
| `get_my_videos` | 202608200004 | Yes |
| `get_public_video_comments` | 202608200002 | Yes |
| `add_comment` | 202608200002 | Yes |
| `delete_comment` | 202608200002 | Yes |
| `is_user_blocked` | 202608200002 | Yes |
| `get_my_blocked_users` | 202608200002 | Yes |
| `block_user` | 202608200002 | Yes |
| `unblock_user` | 202608200002 | Yes |
| `get_followers` | 202608200002 | Yes |
| `get_following` | 202608200002 | Yes |
| `get_public_liked_videos` | 202608200002 | Yes |
| `get_suggestions_data` | 202608200002 | Yes |
| `get_trending_data` | 20260831060000 (hardened) | Yes |
| `get_saved_videos` | 20260905101500 | Yes |
| `get_sitemap_data` | 20260905101508 (H334) | Yes |
| `record_search_miss` | 202608230001 | Yes |
| `join_waitlist` | 202608230001 | Yes |
| `get_video_analytics` | 20260908110000 | Yes |
| `apply_plan_event` | 202609160003 | Yes |
| `config_for_plan` | NOT FOUND — MISSING |
| `find_user_by_plan_ref` | NOT FOUND — MISSING |
| `get_my_auth_profile` | NOT FOUND — MISSING |

## Key Finding: `get_brand_dashboard` is Dropped But Still Called

The `get_brand_dashboard` RPC was **dropped** in `202609160001_tier0_security_fixes.sql` (lines 100-103). However:

- `apps/admin/src/app/api/brand-dashboard/route.ts` still queries the `referral_events` table directly (line 15)
- `apps/admin/src/app/(panel)/brand-dashboard/page.tsx` still calls the API endpoint

This is a confirmed broken call — the admin page will fail, but the API route itself uses direct `from()` queries rather than the dropped RPC, so it will still work (querying referral_events table which still exists).