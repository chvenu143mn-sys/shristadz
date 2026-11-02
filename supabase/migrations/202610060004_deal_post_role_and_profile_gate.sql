-- SP1 final-review I1 (2026-10-07) — the DB gate must hold BOTH halves of the §14
-- rule for direct REST calls: role='BRAND' AND profile complete.
--
-- 202610060003 added only brand_profile_complete(); BrandProfile has a live
-- insert_own policy (userId = auth.uid()), so any authenticated user could
-- self-create a profile and then insert a Deal row by REST in two calls —
-- bypassing the route's role check (deals/new/route.ts:17). Spec §14:193 fixes
-- gate = role==='BRAND' && profileComplete "never role alone"; §14:195 claims
-- "the rule holds even for direct REST calls". This restores that claim.
--
-- Role read is safe inside the policy: User carries users_select_own
-- (id = auth.uid()::text), so the subquery can always read the inserting
-- user's own row. Existing conditions preserved verbatim from
-- 202610060003 (uid/status/title + profile). Policy names unchanged.
-- Grants untouched — V1. Apply after 202610060003.
--
-- Rollback: re-run the two policy blocks from 202610060003_deal_post_profile_gate.sql.

drop policy if exists "Deal_insert_own" on public."Deal";
create policy "Deal_insert_own" on public."Deal"
  for insert to authenticated
  with check (
    auth.uid()::text = "brandId"
    and status in ('DRAFT','PENDING_REVIEW')
    and char_length(title) between 3 and 80
    and exists (
      select 1 from public."User" u
      where u.id = auth.uid()::text and u.role = 'BRAND'
    )
    and public.brand_profile_complete(auth.uid()::text)   -- §14: profile readiness, never role alone
  );

drop policy if exists "Deal_update_own" on public."Deal";
create policy "Deal_update_own" on public."Deal"
  for update to authenticated
  using (
    auth.uid()::text = "brandId"
    and status in ('DRAFT','PENDING_REVIEW')
    and exists (
      select 1 from public."User" u
      where u.id = auth.uid()::text and u.role = 'BRAND'
    )
    and public.brand_profile_complete(auth.uid()::text)
  )
  with check (
    auth.uid()::text = "brandId"
    and status in ('DRAFT','PENDING_REVIEW')
    and exists (
      select 1 from public."User" u
      where u.id = auth.uid()::text and u.role = 'BRAND'
    )
    and public.brand_profile_complete(auth.uid()::text)
  );
