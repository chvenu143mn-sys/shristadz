-- Phase 1: Push notification tables
-- Extends existing notification infrastructure (Notification, user_notification_preferences)

-- ============================================================
-- push_subscriptions: multi-device push subscription storage
-- ============================================================
CREATE TABLE IF NOT EXISTS push_subscriptions (
  id          uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id     text NOT NULL REFERENCES "User"(id) ON DELETE CASCADE,
  endpoint    text NOT NULL,
  p256dh      text NOT NULL,
  auth_key    text NOT NULL,
  user_agent  text,
  device_name text,
  created_at  timestamptz NOT NULL DEFAULT now(),
  updated_at  timestamptz NOT NULL DEFAULT now(),
  last_seen_at timestamptz,
  revoked_at  timestamptz
);

-- Prevent duplicate endpoint registrations per user
CREATE UNIQUE INDEX IF NOT EXISTS idx_push_subscriptions_user_endpoint
  ON push_subscriptions (user_id, endpoint);

CREATE INDEX IF NOT EXISTS idx_push_subscriptions_user_id
  ON push_subscriptions (user_id);

CREATE INDEX IF NOT EXISTS idx_push_subscriptions_endpoint
  ON push_subscriptions (endpoint);

CREATE INDEX IF NOT EXISTS idx_push_subscriptions_revoked
  ON push_subscriptions (revoked_at)
  WHERE revoked_at IS NULL;

-- Auto-touch updated_at
CREATE OR REPLACE FUNCTION touch_push_subscription_updated_at()
RETURNS trigger AS $$
BEGIN
  NEW.updated_at = now();
  RETURN NEW;
END;
$$ LANGUAGE plpgsql;

DROP TRIGGER IF EXISTS trg_push_subscriptions_updated_at ON push_subscriptions;
CREATE TRIGGER trg_push_subscriptions_updated_at
  BEFORE UPDATE ON push_subscriptions
  FOR EACH ROW EXECUTE FUNCTION touch_push_subscription_updated_at();

-- ============================================================
-- Extend Notification table types (Prisma-managed table)
-- Add MENTION, PRODUCT_UPDATE, PRICE_DROP, CREATOR_UPDATE,
-- BRAND_OPPORTUNITY, POLICY_UPDATE, SECURITY
-- ============================================================
ALTER TABLE "Notification" DROP CONSTRAINT IF EXISTS "Notification_type_check";
ALTER TABLE "Notification" ADD CONSTRAINT "Notification_type_check"
  CHECK (type IN (
    'LIKE','COMMENT','FOLLOW','MENTION',
    'PRODUCT_UPDATE','PRICE_DROP','CREATOR_UPDATE','BRAND_OPPORTUNITY',
    'POLICY_UPDATE','SECURITY',
    'broadcast','legal'
  ));

-- ============================================================
-- Extend user_notification_preferences with granular toggles
-- ============================================================
ALTER TABLE user_notification_preferences
  ADD COLUMN IF NOT EXISTS likes          boolean DEFAULT true,
  ADD COLUMN IF NOT EXISTS comments       boolean DEFAULT true,
  ADD COLUMN IF NOT EXISTS followers      boolean DEFAULT true,
  ADD COLUMN IF NOT EXISTS mentions       boolean DEFAULT true,
  ADD COLUMN IF NOT EXISTS product_updates boolean DEFAULT true,
  ADD COLUMN IF NOT EXISTS price_drops    boolean DEFAULT false,
  ADD COLUMN IF NOT EXISTS creator_updates boolean DEFAULT true,
  ADD COLUMN IF NOT EXISTS brand_opportunities boolean DEFAULT false,
  ADD COLUMN IF NOT EXISTS platform_updates boolean DEFAULT true,
  ADD COLUMN IF NOT EXISTS security_alerts boolean DEFAULT true;

-- ============================================================
-- RPC: upsert push subscription (idempotent)
-- ============================================================
CREATE OR REPLACE FUNCTION upsert_push_subscription(
  p_endpoint text,
  p_p256dh   text,
  p_auth     text,
  p_user_agent text DEFAULT NULL,
  p_device_name text DEFAULT NULL
)
RETURNS uuid
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_user_id text;
  v_id      uuid;
BEGIN
  v_user_id := auth.uid()::text;
  IF v_user_id IS NULL THEN
    RAISE EXCEPTION 'Not authenticated';
  END IF;

  INSERT INTO push_subscriptions (user_id, endpoint, p256dh, auth_key, user_agent, device_name)
  VALUES (v_user_id, p_endpoint, p_p256dh, p_auth, p_user_agent, p_device_name)
  ON CONFLICT (user_id, endpoint) DO UPDATE SET
    p256dh = EXCLUDED.p256dh,
    auth_key = EXCLUDED.auth_key,
    user_agent = EXCLUDED.user_agent,
    device_name = EXCLUDED.device_name,
    revoked_at = NULL,
    last_seen_at = now(),
    updated_at = now()
  RETURNING id INTO v_id;

  RETURN v_id;
END;
$$;

GRANT EXECUTE ON FUNCTION upsert_push_subscription(text, text, text, text, text)
  TO authenticated;

-- ============================================================
-- RPC: revoke push subscription (soft-delete)
-- ============================================================
CREATE OR REPLACE FUNCTION revoke_push_subscription(p_endpoint text)
RETURNS void
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_user_id text;
BEGIN
  v_user_id := auth.uid()::text;
  IF v_user_id IS NULL THEN
    RAISE EXCEPTION 'Not authenticated';
  END IF;

  UPDATE push_subscriptions
  SET revoked_at = now()
  WHERE endpoint = p_endpoint
    AND user_id = v_user_id
    AND revoked_at IS NULL;
END;
$$;

GRANT EXECUTE ON FUNCTION revoke_push_subscription(text)
  TO authenticated;

-- ============================================================
-- RPC: get user's active push subscriptions
-- ============================================================
CREATE OR REPLACE FUNCTION get_my_push_subscriptions()
RETURNS SETOF push_subscriptions
LANGUAGE sql
SECURITY DEFINER
SET search_path = public
STABLE
AS $$
  SELECT * FROM push_subscriptions
  WHERE user_id = auth.uid()::text
    AND revoked_at IS NULL
  ORDER BY last_seen_at DESC NULLS LAST;
$$;

GRANT EXECUTE ON FUNCTION get_my_push_subscriptions()
  TO authenticated;

-- ============================================================
-- RPC: mark subscription as seen (update last_seen_at)
-- ============================================================
CREATE OR REPLACE FUNCTION touch_push_subscription(p_endpoint text)
RETURNS void
LANGUAGE sql
SECURITY DEFINER
SET search_path = public
AS $$
  UPDATE push_subscriptions
  SET last_seen_at = now()
  WHERE endpoint = p_endpoint
    AND user_id = auth.uid()::text;
$$;

GRANT EXECUTE ON FUNCTION touch_push_subscription(text)
  TO authenticated;

-- ============================================================
-- RPC: get user notification preferences (read)
-- ============================================================
CREATE OR REPLACE FUNCTION get_my_notification_preferences()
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
  WHERE user_id = auth.uid()::text;
$$;

GRANT EXECUTE ON FUNCTION get_my_notification_preferences()
  TO authenticated;

-- ============================================================
-- RPC: upsert notification preferences (full)
-- ============================================================
CREATE OR REPLACE FUNCTION set_my_notification_preferences(
  p_likes           boolean DEFAULT NULL,
  p_comments        boolean DEFAULT NULL,
  p_followers       boolean DEFAULT NULL,
  p_mentions        boolean DEFAULT NULL,
  p_product_updates boolean DEFAULT NULL,
  p_price_drops     boolean DEFAULT NULL,
  p_creator_updates boolean DEFAULT NULL,
  p_brand_opportunities boolean DEFAULT NULL,
  p_platform_updates boolean DEFAULT NULL,
  p_security_alerts  boolean DEFAULT NULL,
  p_legal_updates_push boolean DEFAULT NULL,
  p_marketing_email  boolean DEFAULT NULL
)
RETURNS void
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_user_id text;
BEGIN
  v_user_id := auth.uid()::text;
  IF v_user_id IS NULL THEN
    RAISE EXCEPTION 'Not authenticated';
  END IF;

  INSERT INTO user_notification_preferences (user_id)
  VALUES (v_user_id)
  ON CONFLICT (user_id) DO NOTHING;

  UPDATE user_notification_preferences SET
    likes           = COALESCE(p_likes, user_notification_preferences.likes),
    comments        = COALESCE(p_comments, user_notification_preferences.comments),
    followers       = COALESCE(p_followers, user_notification_preferences.followers),
    mentions        = COALESCE(p_mentions, user_notification_preferences.mentions),
    product_updates = COALESCE(p_product_updates, user_notification_preferences.product_updates),
    price_drops     = COALESCE(p_price_drops, user_notification_preferences.price_drops),
    creator_updates = COALESCE(p_creator_updates, user_notification_preferences.creator_updates),
    brand_opportunities = COALESCE(p_brand_opportunities, user_notification_preferences.brand_opportunities),
    platform_updates = COALESCE(p_platform_updates, user_notification_preferences.platform_updates),
    security_alerts  = COALESCE(p_security_alerts, user_notification_preferences.security_alerts),
    legal_updates_push = COALESCE(p_legal_updates_push, user_notification_preferences.legal_updates_push),
    marketing_email  = COALESCE(p_marketing_email, user_notification_preferences.marketing_email)
  WHERE user_id = v_user_id;
END;
$$;

GRANT EXECUTE ON FUNCTION set_my_notification_preferences(
  boolean, boolean, boolean, boolean, boolean, boolean,
  boolean, boolean, boolean, boolean, boolean, boolean
) TO authenticated;

-- ============================================================
-- RPC: get active push subscriptions for a user (service-role only)
-- Used by Edge Function to send push
-- ============================================================
CREATE OR REPLACE FUNCTION get_user_push_subscriptions(p_user_id text)
RETURNS SETOF push_subscriptions
LANGUAGE sql
SECURITY DEFINER
SET search_path = public
STABLE
AS $$
  SELECT * FROM push_subscriptions
  WHERE user_id = p_user_id
    AND revoked_at IS NULL
  ORDER BY last_seen_at DESC NULLS LAST;
$$;

GRANT EXECUTE ON FUNCTION get_user_push_subscriptions(text)
  TO service_role;

-- ============================================================
-- RPC: mark expired push subscription (service-role only)
-- ============================================================
CREATE OR REPLACE FUNCTION mark_push_subscription_expired(p_endpoint text)
RETURNS void
LANGUAGE sql
SECURITY DEFINER
SET search_path = public
AS $$
  UPDATE push_subscriptions
  SET revoked_at = now()
  WHERE endpoint = p_endpoint
    AND revoked_at IS NULL;
$$;

GRANT EXECUTE ON FUNCTION mark_push_subscription_expired(text)
  TO service_role;

-- ============================================================
-- RPC: get unread notification count
-- ============================================================
CREATE OR REPLACE FUNCTION get_unread_notification_count()
RETURNS bigint
LANGUAGE sql
SECURITY DEFINER
SET search_path = public
STABLE
AS $$
  SELECT COUNT(*)::bigint
  FROM "Notification"
  WHERE "userId" = auth.uid()::text
    AND "isRead" = false;
$$;

GRANT EXECUTE ON FUNCTION get_unread_notification_count()
  TO authenticated;
