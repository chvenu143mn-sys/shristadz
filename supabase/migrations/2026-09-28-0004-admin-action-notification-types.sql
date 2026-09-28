-- Two-way admin alerts: admin actions now notify the affected user.
-- New types: REPORT_UPDATE (reporter), MODERATION (creator), ACCOUNT_UPDATE (user).
-- service_role bypasses RLS but NOT check constraints — widen the CHECK first.

ALTER TABLE "Notification" DROP CONSTRAINT IF EXISTS "Notification_type_check";
ALTER TABLE "Notification" ADD CONSTRAINT "Notification_type_check"
  CHECK (type IN (
    'LIKE','COMMENT','FOLLOW','MENTION',
    'PRODUCT_UPDATE','PRICE_DROP','CREATOR_UPDATE','BRAND_OPPORTUNITY',
    'POLICY_UPDATE','SECURITY',
    'broadcast','legal',
    'SUBSCRIPTION',
    'REPORT_UPDATE','MODERATION','ACCOUNT_UPDATE'
  ));
