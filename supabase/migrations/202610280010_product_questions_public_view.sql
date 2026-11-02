-- 202610280003_product_questions_public_view.sql
-- SEC-018 close-out (audit re-verification 2026-10-28): the API route already stopped
-- selecting "userId" from product_questions, but the RLS policy
-- "product_questions readable by everyone" (to anon, authenticated, using (true))
-- still exposed the full row to any direct PostgREST caller holding the public
-- anon key -- GET /rest/v1/product_questions?select=userId remained an id oracle.
-- RLS policies cannot hide columns, so public reads move to a definer-rights view
-- that never projects "userId":
--   * anon:  SELECT only on the view (table SELECT revoked)
--   * authenticated: table SELECT narrowed to own rows + rows on own products
--     (keeps the INSERT..RETURNING and creator-answer UPDATE flows working)
--   * service_role: unaffected (bypasses RLS, keeps full table access)
-- Apply via Supabase SQL editor / MCP. NOT safe for prisma db push.

create or replace view public.product_questions_public as
  select id, "productId", question, answer, "createdAt", username
  from public.product_questions;

grant select on public.product_questions_public to anon, authenticated;

drop policy if exists "product_questions readable by everyone" on public.product_questions;

create policy "product_questions read own or creator"
  on public.product_questions for select
  to authenticated
  using (
    auth.uid()::text = "userId"
    or auth.uid()::text = (
      select v."creatorId" from public."ProductLink" pl
      join public."Video" v on v."id" = pl."videoId"
      where pl."id" = "productId"
    )
  );

revoke select on public.product_questions from anon;
