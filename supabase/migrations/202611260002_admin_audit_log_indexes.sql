-- ── Admin audit log read paths ────────────────────────────────────────────
-- `admin_audit_log` is append-only (202608200002 revokes UPDATE/DELETE from
-- public and service_role and hard-blocks them with a trigger) and nothing
-- prunes it, so it is the fastest-growing table in the schema. It shipped with
-- only its primary key, which means both of its read paths scanned and sorted
-- the whole table:
--
--   * review detail page   : where resource_type/resource_id, newest 50
--                            (apps/admin/src/app/api/videos/[id]/route.ts)
--   * Audit Log console    : order by created_at desc, offset paged + count
--                            (apps/admin/src/app/api/audit-logs/route.ts)
--
-- At 351 rows that is free; at a million it is seconds per video open. Both
-- indexes are additive and read-only-safe to build.
--
-- The table is not created by any migration in this repo, so this is guarded the
-- same way 202608200002 guards its trigger: a from-scratch rebuild that has no
-- such table must not fail here.
do $$
begin
  if to_regclass('public.admin_audit_log') is not null then
    execute '
      create index if not exists idx_admin_audit_log_resource
        on public.admin_audit_log (resource_type, resource_id, created_at desc)';
    execute '
      create index if not exists idx_admin_audit_log_created
        on public.admin_audit_log (created_at desc)';
  end if;
end;
$$;
