-- GN-21: product_questions_public is a read-only projection over product_questions
-- (it exists to hide "userId"). It is auto-updatable and owned by postgres with
-- security_invoker off, so anon/authenticated DML through it ran with the owner's
-- privileges and bypassed the base table's RLS entirely.
revoke all on table public.product_questions_public from public, anon, authenticated;
grant select on table public.product_questions_public to anon, authenticated;

-- TRUNCATE bypasses RLS and REFERENCES/TRIGGER are owner-only DDL rights; no client
-- role needs any of them. Sweep every relation kind a client can reach: tables,
-- partitioned tables, views, materialized views and foreign tables.
do $$
declare
  r record;
begin
  for r in
    select c.relname
      from pg_class c
     where c.relnamespace = 'public'::regnamespace
       and c.relkind in ('r', 'p', 'v', 'm', 'f')
     order by c.relname
  loop
    execute format(
      'revoke truncate, references, trigger on table public.%I from public, anon, authenticated',
      r.relname
    );
  end loop;
end
$$;

-- Deal/Report keep RLS-scoped UPDATE/DELETE for authenticated users, but anon has
-- no policy that can ever match, so the grants are dead weight on the public role.
revoke update, delete on table public."Deal" from anon;
revoke update, delete on table public."Report" from anon;
