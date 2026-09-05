-- 20260905101100_gf23_explicit_function_grants.sql
-- GF-23: explicit per-role EXECUTE revokes + notification_archive PK.
-- ROOT CAUSE (verified 2026-09-05 via pg_default_acl): this project's
-- pg_default_acl grants EXECUTE on every new public-schema function to
-- anon+authenticated EXPLICITLY (not via PUBLIC). Therefore the common
-- `REVOKE ... FROM PUBLIC` pattern used across older migrations is a NO-OP
-- for those roles — has_function_privilege('anon', ...) stayed true after
-- the 2026-09-05 waves. Always revoke each role BY NAME (as below).
-- The `revoke ... from public` lines in the wave files are inert but harmless.
-- Apply via Supabase SQL editor / supabase MCP. NOT safe for prisma db push.
-- Rollback: re-grant per function as needed; drop constraint notification_archive_pkey.

revoke all on function public.log_platform_event(text, text, text, jsonb) from anon, authenticated;
revoke all on function public.archive_read_notifications(interval) from anon, authenticated;
revoke all on function public.expire_video_upload_sessions() from anon, authenticated;
revoke all on function public.get_notifications_feed(text, text, int) from anon;
revoke all on function public.create_upload_session(text, text) from anon;
revoke all on function public.delete_my_video(text) from anon;
revoke all on function public.toggle_like(text) from anon;
revoke all on function public.add_comment(text, text) from anon;
revoke all on function public.toggle_follow(text) from anon;
revoke all on function public.dispatch_push_on_notification() from anon, authenticated;
revoke all on function public.process_push_queue(int) from anon, authenticated;

alter table public.notification_archive add primary key (id);
