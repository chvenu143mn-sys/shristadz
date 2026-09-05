-- 20260905101513_h36_feed_detail_grants.sql
-- H3-6: 20260831050000 shipped two empty-signature ACL lines
-- (`revoke all on function public.() ...` / `grant execute on function
-- public.() ...`) that match no function and are no-ops at best (error at
-- worst), leaving get_feed_videos / get_video_detail on whatever ACL the live
-- DB happened to carry. Fix: proper signatures with explicit per-role
-- revoke+grant for anon/authenticated/service_role. Function bodies untouched.
-- Apply via Supabase SQL editor / supabase MCP. NOT safe for prisma db push.
-- Rollback: ACL-only — re-grant/revoke per function as needed.

revoke all on function public.get_feed_videos(integer, timestamp with time zone, text, text, text, text[], text) from public;
revoke all on function public.get_feed_videos(integer, timestamp with time zone, text, text, text, text[], text) from anon, authenticated, service_role;
grant execute on function public.get_feed_videos(integer, timestamp with time zone, text, text, text, text[], text) to anon, authenticated, service_role;

revoke all on function public.get_video_detail(text) from public;
revoke all on function public.get_video_detail(text) from anon, authenticated, service_role;
grant execute on function public.get_video_detail(text) to anon, authenticated, service_role;
