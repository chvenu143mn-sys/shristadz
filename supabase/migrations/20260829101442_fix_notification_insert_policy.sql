-- BUG-6 fix (1/5): Notification table had no INSERT policy for authenticated
-- users, so LIKE/COMMENT/FOLLOW notifications created by engagement RPCs
-- failed RLS and 500'd the whole API call.
-- System-generated notifications only: recipient must NOT be the acting user,
-- and type must be one of the system types.

CREATE POLICY "notifications_insert_system"
ON public."Notification"
FOR INSERT
TO authenticated
WITH CHECK (
  "userId" <> auth.uid()::text
  AND type IN (
    'LIKE', 'COMMENT', 'FOLLOW', 'MENTION', 'PRODUCT_UPDATE', 'PRICE_DROP',
    'CREATOR_UPDATE', 'BRAND_OPPORTUNITY', 'POLICY_UPDATE', 'SECURITY',
    'broadcast', 'legal'
  )
);
