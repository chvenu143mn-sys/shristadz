# RLS POLICIES — Getnayi Database

## Overview

All tables in the Getnayi Supabase schema have Row Level Security (RLS) enabled. Policies use the `is_admin()` security-definer function which was fixed for recursion in migration `20260829102139_fix_is_admin_recursion.sql`.

## Tables and Policies

### Public Tables (readable by all)
These tables allow select-by-all; admin gets full CRUD.

| Table | Select | Insert | Update | Delete | Grant |
|---|---|---|---|---|---|
| Product | USING (true) | admin only | admin only | admin only | anon/authenticated can SELECT |
| Category | USING (true) | admin only | admin only | admin only | anon/authenticated can SELECT |

### User-Owned Tables
These tables restrict access to the authenticated owner.

| Table | Select | Insert | Update | Delete | Notes |
|---|---|---|---|---|---|
| User | admin only* | self only | self only | self only | RLS via is_admin for admin access |
| saved_product_alerts | USING (user_id = auth.uid()) | WITH CHECK (user_id = auth.uid()) | USING (user_id = auth.uid()) | USING (user_id = auth.uid()) | Owner-only |
| product_questions | admin only | authenticated | owner only | admin only | Q&A system |

### Interaction/Event Tables
These tables record events but restrict reads.

| Table | Select | Insert | Update | Delete | Notes |
|---|---|---|---|---|---|
| interaction_events | admin only | via RPC only | admin only | admin only | Intent graph |
| creator_earnings | FOR ALL USING (false) | none (via RPC) | none | none | TO BE REMOVED |
| referral_events | FOR ALL USING (false) | via RPC only | none | none | KEEP (account attribution) |
| affiliate_clicks | FOR ALL USING (false) | via /api/r/affiliate | none | none | TO BE REMOVED |
| webhook_events | admin/service_role only | via RPC | resolved only | none | Webhook idempotency |
| admin_audit_log | admin/service_role only | via RPC | none | none | Security logging |
| csp_reports | admin/service_role only | public insert | none | none | CSP violation reports |

### Content Tables
| Table | Select | Insert | Update | Delete | Notes |
|---|---|---|---|---|---|
| Video | public (published only) | creator only | creator only | creator only | Status-gated queries |
| VideoUpload | creator only | creator only | creator only | creator only | Upload sessions |
| ProductLink | public (published) | creator only | creator only | creator only | Product associations |
| Notification | owner only | via triggers/RPC | owner only | owner only | In-app notifications |
| Comment | public (non-blocked) | authenticated | owner only | admin/owner | With blocking |
| BrandProfile | public | owner only | owner only | owner only | Brand pages |
| brand_pilots | FOR ALL USING (false) | admin only | admin only | admin only | Research phase |
| BrandPilotProducts | FOR ALL USING (false) | admin only | admin only | admin only | Research phase |

### System/Support Tables
| Table | Select | Insert | Update | Delete | Notes |
|---|---|---|---|---|---|
| Subscription | admin/service_role | admin/service_role | admin/service_role | admin/service_role | Server-side only |
| subscription_audit | admin/service_role | via apply_plan_event | none | none | Plan transitions |
| UsageCounter | admin/service_role | via reserve_video_upload | none | none | Upload quotas |
| AppSetting | admin/service_role | admin/service_role | admin/service_role | admin/service_role | Config |
| admin_audit_log | admin/service_role | via logAdminAction | none | none | Admin activity log |
| security_events | admin/service_role | via logSecurityEvent | none | none | Security events |
| push_subscriptions | owner only | authenticated | owner only | owner only | Web push |
| product_catalog | public | service_role | service_role | service_role | Normalized catalog |
| waitlist | admin | public insert | admin/service_role | admin | Email waitlist |

## Security-Definer Function Access

| Function | Granted To | Purpose |
|---|---|---|
| get_creator_earnings_summary | authenticated, service_role | REMOVAL TARGET |
| get_me_data | authenticated, service_role | User profile + referral |
| claim_referral | authenticated, service_role | Referral attribution |
| record_referral_visit | anon, authenticated, service_role | Referral visit tracking |
| get_brand_dashboard | DROPPED | Was brand metrics |
| get_product_catalog_detail | anon, authenticated, service_role | Product aggregation |
| upsert_product_from_link | service_role | Product normalization |
| get_retention_cohorts | service_role | Admin retention metrics |
| apply_plan_event | authenticated, service_role | Plan transitions |
| config_for_plan | NOT GRANTED (MISSING RPC) | Subscription config |
| find_user_by_plan_ref | NOT GRANTED (MISSING RPC) | Webhook user lookup |
| get_my_auth_profile | NOT GRANTED (MISSING RPC) | Auth profile |
| toggle_like | authenticated, service_role | Like/unlike |
| add_comment | authenticated, service_role | Comments |
| toggle_follow | authenticated, service_role | Follow/unfollow |
| toggle_save | authenticated, service_role | Save/unsave |
| get_video_detail | anon, authenticated, service_role | Video data |
| get_video_analytics | authenticated, service_role | Video analytics |
| get_video_social_proof | anon, authenticated, service_role | Social proof |
| record_events_batch | authenticated, service_role | Intent graph |
| increment_views_batch | revoked from anon (202609160001) | View counting |
| record_product_click | authenticated, service_role | Product clicks |
| create_upload_session | authenticated, service_role | Upload sessions |
| publish_video | authenticated, service_role | Video publishing |
| delete_my_video | authenticated, service_role | Video deletion |
| get_my_video_meta | authenticated, service_role | Video metadata |
| reserve_video_upload | authenticated, service_role | Upload quota |
| release_video_upload | authenticated, service_role | Upload release |
| get_video_analytics | authenticated, service_role | Analytics |
| get_saved_videos | authenticated, service_role | Saved videos |
| get_notifications_feed | authenticated, service_role | Notifications |
| upsert_push_subscription | authenticated, service_role | Push sub |
| record_notification_event | authenticated, service_role | Notification tracking |

## Key Security Observations

1. **RLS is consistently applied** - every table has policies
2. **is_admin() is SECURITY DEFINER** - fixed for recursion, called by policies
3. **creator_earnings has deny-all policy** - FOR ALL USING (false) - no access even for creator
4. **referral_events has deny-all** - only accessible via RPC
5. **Missing RPCs have NO grants** - get_my_auth_profile, config_for_plan, find_user_by_plan_ref
6. **Service_role has broad grants** - used only in server-side admin code
7. **No anon access to sensitive data** - all sensitive tables deny public access

## RLS Violations / Concerns

1. The `User.referralCode`, `User.referredBy`, `User.referralCount` columns may be visible to other users through the `get_user_profile` RPC - need to verify the policy masks these for non-self
2. The `is_admin()` function itself needs to be verified for SQL injection safety
3. After removing creator_earnings, ensure no orphaned policies remain
