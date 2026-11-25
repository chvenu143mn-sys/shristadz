-- An authenticated user could insert a SECURITY / POLICY_UPDATE / broadcast
-- notification into ANOTHER user's inbox with the anon key. That is a phishing
-- primitive. All app notification producers use the service-role client or a
-- definer RPC, so no user-facing INSERT path needs this policy.

drop policy if exists "notifications_insert_system" on public."Notification";
revoke insert on public."Notification" from authenticated;

-- Defensive: keep SELECT/UPDATE-to-read-own behaviour untouched. Service role
-- (used by all server-side producers) bypasses RLS and is unaffected.
