-- 20260905101300_gf24_videoupload_rls_initplan.sql
-- GF-24: rewrite the two VideoUpload RLS policies with (select auth.uid()) so
-- the auth function is evaluated once per query instead of per row
-- (supabase-postgres-best-practices: security-rls-performance). Logic unchanged:
-- authenticated users see/insert only their own rows.
-- Apply via Supabase SQL editor / supabase MCP. NOT safe for prisma db push.
-- Rollback: drop + recreate with bare auth.uid() (prior definitions).

drop policy if exists video_upload_insert_own on public."VideoUpload";
create policy video_upload_insert_own on public."VideoUpload"
  for insert to authenticated
  with check ("userId" = (select auth.uid()));

drop policy if exists video_upload_select_own on public."VideoUpload";
create policy video_upload_select_own on public."VideoUpload"
  for select to authenticated
  using ("userId" = (select auth.uid()));
