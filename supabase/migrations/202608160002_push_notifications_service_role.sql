-- Phase 1b: service-role preference lookup for the send-push Edge Function
-- get_my_notification_preferences is auth.uid()-scoped; the Edge Function
-- runs as service_role with a target p_user_id, so it needs an explicit variant.

CREATE OR REPLACE FUNCTION get_user_notification_preferences(p_user_id text)
RETURNS TABLE (
  likes boolean,
  comments boolean,
  followers boolean,
  mentions boolean,
  product_updates boolean,
  price_drops boolean,
  creator_updates boolean,
  brand_opportunities boolean,
  platform_updates boolean,
  security_alerts boolean,
  legal_updates_push boolean,
  marketing_email boolean
)
LANGUAGE sql
SECURITY DEFINER
SET search_path = public
STABLE
AS $$
  SELECT
    COALESCE(likes, true),
    COALESCE(comments, true),
    COALESCE(followers, true),
    COALESCE(mentions, true),
    COALESCE(product_updates, true),
    COALESCE(price_drops, false),
    COALESCE(creator_updates, true),
    COALESCE(brand_opportunities, false),
    COALESCE(platform_updates, true),
    COALESCE(security_alerts, true),
    COALESCE(legal_updates_push, true),
    COALESCE(marketing_email, false)
  FROM user_notification_preferences
  WHERE user_id = p_user_id;
$$;

GRANT EXECUTE ON FUNCTION get_user_notification_preferences(text)
  TO service_role;
