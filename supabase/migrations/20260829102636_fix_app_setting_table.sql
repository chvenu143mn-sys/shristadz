-- BUG-6 fix (3/5): the push-dispatch trigger function
-- dispatch_push_on_notification() reads app_setting.push_dispatch_secret,
-- but the app_setting table was never created. Every Notification insert
-- failed with 42P01 (relation "app_setting" does not exist).

CREATE TABLE IF NOT EXISTS public.app_setting (
  key text PRIMARY KEY,
  value text,
  updated_at timestamptz NOT NULL DEFAULT now()
);

ALTER TABLE public.app_setting ENABLE ROW LEVEL SECURITY;

-- Deny all access from the authenticated client role (anon is denied
-- implicitly by RLS default-deny). Only service_role (bypasses RLS)
-- and SECURITY DEFINER functions may read/write settings.
CREATE POLICY "app_setting_service_all"
ON public.app_setting
FOR ALL
TO authenticated
USING (false)
WITH CHECK (false);
