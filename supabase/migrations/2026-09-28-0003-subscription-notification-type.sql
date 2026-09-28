-- Subscription lifecycle alerts (Job 2): allow the SUBSCRIPTION notification type.
-- service_role bypasses RLS but NOT check constraints, so the CHECK must widen
-- before notifySubscriptionEvent() can insert payment/cancellation/expiry rows.

ALTER TABLE "Notification" DROP CONSTRAINT IF EXISTS "Notification_type_check";
ALTER TABLE "Notification" ADD CONSTRAINT "Notification_type_check"
  CHECK (type IN (
    'LIKE','COMMENT','FOLLOW','MENTION',
    'PRODUCT_UPDATE','PRICE_DROP','CREATOR_UPDATE','BRAND_OPPORTUNITY',
    'POLICY_UPDATE','SECURITY',
    'broadcast','legal',
    'SUBSCRIPTION'
  ));
