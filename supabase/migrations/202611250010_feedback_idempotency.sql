-- Retry-safe feedback submissions: a repeated key returns the stored success
-- instead of sending a second email. Service-role only.

create table if not exists public.feedback_requests (
  key text primary key,
  user_id text not null,
  created_at timestamptz not null default now()
);

alter table public.feedback_requests enable row level security;
revoke all on public.feedback_requests from anon, authenticated;

create or replace function public.claim_feedback_request(
  p_key text,
  p_user_id text
) returns boolean
language plpgsql
security definer
set search_path = public
as $$
begin
  if p_key is null or length(p_key) < 16 or length(p_key) > 128 then
    raise exception 'invalid idempotency key' using errcode = '22023';
  end if;
  insert into public.feedback_requests (key, user_id)
  values (p_key, p_user_id)
  on conflict (key) do nothing;
  return found;
end;
$$;

revoke all on function public.claim_feedback_request(text, text) from public;
grant execute on function public.claim_feedback_request(text, text) to service_role;
