-- ============================================================================
-- 202610190003_fix_reserve_deal_post_slot_id.sql
--
-- Deal posting is broken for every brand on a fresh database, for two
-- independent reasons. Both are in this migration's scope:
--
-- 1. reserve_deal_post() inserts into "DealSlot" without an id:
--
--        insert into public."DealSlot" ("categoryId", "brandId", "status", "reservedAt")
--        values (v_categoryId, p_user_id, 'RESERVED', now())
--
--    but "DealSlot".id is `text NOT NULL` with NO default (202610180001), so
--    the insert raised
--
--        23502: null value in column "id" of relation "DealSlot"
--               violates not-null constraint
--
--    and POST /api/deals/new answered 500 SLOT_RESERVATION_FAILED. This is the
--    path taken by every brand that has no pre-provisioned AVAILABLE slot,
--    which on a fresh install is every brand.
--
-- 2. The route defaults to category slug 'main' when the request carries no
--    category, and reserve_deal_post() resolves that slug against
--    "DealCategory" WHERE "isActive" = true. That table ships EMPTY (it is
--    admin-managed at apps/admin /deal-categories), so even after (1) is fixed
--    the RPC returns null and the route answers 403 DEAL_LIMIT_REACHED —
--    indistinguishable from a genuine quota exhaustion. Seeding the default
--    category is therefore part of making the documented default work at all.
--
-- The id generation matches how the rest of the schema treats these text ids
-- (application-generated UUIDv4, per the 202610180001 header comment); doing it
-- in SQL keeps the RPC self-contained and keeps every caller unchanged.
--
-- Idempotent: safe to re-run.
-- ============================================================================

-- ---------------------------------------------------------------------------
-- 1. Seed the default category the route hardcodes (DEFAULT_CATEGORY_SLUG).
--    slotCount mirrors the column default used elsewhere; the RPC does not read
--    it, but the admin console displays it.
-- ---------------------------------------------------------------------------
insert into public."DealCategory" (id, name, slug, "slotCount", "isActive")
values (gen_random_uuid()::text, 'Main', 'main', 10, true)
on conflict (slug) do nothing;

-- ---------------------------------------------------------------------------
-- 2. reserve_deal_post — mint the slot id, and keep every existing branch.
-- ---------------------------------------------------------------------------
create or replace function public.reserve_deal_post(p_user_id text, p_category_slug text)
returns text
language plpgsql
security definer
set search_path to 'public', 'pg_temp'
as $$
declare
  v_categoryId text;
  v_slotId text;
  v_role text;
begin
  if p_user_id is null or p_category_slug is null then
    return null;
  end if;

  -- Only BRAND users can reserve slots
  select role into v_role from public."User" where id = p_user_id;
  if v_role != 'BRAND' then
    return null;
  end if;

  -- Find the category
  select id into v_categoryId
  from public."DealCategory"
  where slug = p_category_slug and "isActive" = true;

  if v_categoryId is null then
    return null;
  end if;

  -- Try to find an available slot for this brand in this category
  select id into v_slotId
  from public."DealSlot"
  where "categoryId" = v_categoryId and "brandId" = p_user_id and "status" = 'AVAILABLE'
  for update skip locked
  limit 1;

  if v_slotId is not null then
    -- Mark slot as reserved
    update public."DealSlot" set
      "status" = 'RESERVED',
      "reservedAt" = now()
    where id = v_slotId;
    return v_slotId;
  end if;

  -- Try to reserve a new slot (admin has configured capacity).
  -- "DealSlot".id is text NOT NULL with no column default, so it MUST be
  -- supplied here; omitting it raised 23502 and turned every deal post into a
  -- 500 before the Deal row was ever written.
  begin
    insert into public."DealSlot" (id, "categoryId", "brandId", "status", "reservedAt")
    values (gen_random_uuid()::text, v_categoryId, p_user_id, 'RESERVED', now())
    returning id into v_slotId;

    if v_slotId is not null then
      return v_slotId;
    end if;
  exception when unique_violation then
    -- Another transaction beat us to it, try again
    select id into v_slotId
    from public."DealSlot"
    where "categoryId" = v_categoryId and "brandId" = p_user_id and "status" = 'AVAILABLE'
    for update skip locked
    limit 1;

    if v_slotId is not null then
      update public."DealSlot" set
        "status" = 'RESERVED',
        "reservedAt" = now()
      where id = v_slotId;
      return v_slotId;
    end if;
  end;

  return null;
end;
$$;

revoke all on function public.reserve_deal_post(text, text) from public, anon, authenticated;
grant execute on function public.reserve_deal_post(text, text) to service_role;

-- ---------------------------------------------------------------------------
-- 3. Self-verification.
-- ---------------------------------------------------------------------------
do $$
declare
  v_has_default boolean;
  v_has_seed boolean;
begin
  select exists (
    select 1 from information_schema.columns
     where table_schema = 'public' and table_name = 'DealCategory' and column_name = 'slug'
  ) into v_has_default;

  if not v_has_default then
    raise exception 'DealCategory.slug is missing';
  end if;

  select exists (select 1 from public."DealCategory" where slug = 'main' and "isActive" = true)
    into v_has_seed;

  if not v_has_seed then
    raise exception 'default DealCategory row (main) was not seeded';
  end if;

  if exists (
    select 1 from pg_proc p join pg_namespace n on n.oid = p.pronamespace
     where n.nspname = 'public' and p.proname = 'reserve_deal_post'
       and p.prosrc like '%insert into public."DealSlot" ("categoryId"%'
  ) then
    raise exception 'reserve_deal_post still inserts DealSlot without an id';
  end if;
end;
$$;
