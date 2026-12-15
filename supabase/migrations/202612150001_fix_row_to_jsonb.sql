-- 202612150001_fix_row_to_jsonb.sql
--
-- `row_to_jsonb(record)` does not exist in Postgres (the builtin is
-- `to_jsonb(anyelement)`; `row_to_json` returns json, not jsonb). Four RPCs
-- were written against that invented name, so every one of them parsed at
-- creation time (plpgsql bodies are lazily compiled) and then failed at
-- runtime with 42883 "function row_to_jsonb(record) does not exist":
--
--   * public.creator_insights            (202611091002) — creator analytics insights
--   * public.brand_dashboard_stats       (202611091001, redefined 202611140004)
--   * public.brand_deal_stats            (202611091003)
--
-- The affected endpoints (/api/creator/analytics/insights, brand dashboards)
-- were returning 500 in production.
--
-- The live definitions are rewritten in place (pg_get_functiondef → substitute
-- the call → re-execute) rather than re-authored here, so whatever later
-- migration versions are actually deployed stay byte-identical apart from the
-- one broken call. Self-verifying: the migration fails loudly if any public
-- function still mentions the missing name afterwards.

do $fix$
declare
  r record;
  v_def text;
  v_fixed integer := 0;
begin
  for r in
    select p.oid as oid
      from pg_proc p
      join pg_namespace n on n.oid = p.pronamespace
     where n.nspname = 'public'
       and p.prosrc like '%row_to_jsonb(%'
  loop
    v_def := pg_get_functiondef(r.oid);
    execute replace(v_def, 'row_to_jsonb(', 'to_jsonb(');
    v_fixed := v_fixed + 1;
  end loop;

  raise notice 'row_to_jsonb fix: rewrote % function(s)', v_fixed;
end;
$fix$;

do $verify$
declare
  v_left integer;
begin
  select count(*) into v_left
    from pg_proc p
    join pg_namespace n on n.oid = p.pronamespace
   where n.nspname = 'public'
     and p.prosrc like '%row_to_jsonb(%';

  if v_left > 0 then
    raise exception 'row_to_jsonb is still referenced by % public function(s)', v_left;
  end if;
end;
$verify$;
