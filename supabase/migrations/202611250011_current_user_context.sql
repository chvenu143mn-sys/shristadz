-- One anon-safe authorization projection instead of granting table SELECT.
create or replace function public.current_user_context()
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare
  v_role text;
  v_status text;
begin
  if auth.uid() is null then
    return jsonb_build_object('role', 'anonymous', 'status', null);
  end if;
  select role, "accountStatus" into v_role, v_status
  from public."User"
  where "id" = auth.uid()::text;
  return jsonb_build_object('role', coalesce(v_role, 'anonymous'), 'status', v_status);
end;
$$;

revoke all on function public.current_user_context() from public;
grant execute on function public.current_user_context() to anon, authenticated;
