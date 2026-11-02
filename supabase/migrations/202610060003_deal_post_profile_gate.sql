-- SP1 Task 10 (2026-10-06) — deal self-posting gate: profile readiness, never role alone.
--
-- Deal_insert_own / Deal_update_own (def from 202610020001_deals.sql:194-206)
-- gate only on auth.uid() = "brandId" + status (+ title length on insert), so ANY
-- authenticated user whose row says BRAND could self-post the moment approval
-- lands, before a Brand Profile exists (spec §14 / conflict note).
--
-- Both policies now also require public.brand_profile_complete(auth.uid()::text)
-- (def from 202610060001_brand_application.sql). Every pre-existing condition is
-- preserved verbatim: insert keeps auth.uid() = "brandId", status in
-- ('DRAFT','PENDING_REVIEW') and char_length(title) between 3 and 80; update keeps
-- its using-clause pair and gains the printed with check. Policy names unchanged
-- (drop + recreate = true update). Grants untouched — V1: SP1 hardens policies only.
--
-- Apply after 202610060001 (needs brand_profile_complete).
--
-- Rollback:
--   re-run the two policy blocks from 202610020001_deals.sql:194-206.

drop policy if exists "Deal_insert_own" on public."Deal";
create policy "Deal_insert_own" on public."Deal"
  for insert to authenticated
  with check (
    auth.uid()::text = "brandId"
    and status in ('DRAFT','PENDING_REVIEW')
    and char_length(title) between 3 and 80
    and public.brand_profile_complete(auth.uid()::text)   -- §14: profile readiness, never role alone
  );

drop policy if exists "Deal_update_own" on public."Deal";
create policy "Deal_update_own" on public."Deal"
  for update to authenticated
  using (
    auth.uid()::text = "brandId"
    and status in ('DRAFT','PENDING_REVIEW')
    and public.brand_profile_complete(auth.uid()::text)
  )
  with check (auth.uid()::text = "brandId" and status in ('DRAFT','PENDING_REVIEW'));
