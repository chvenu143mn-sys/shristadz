-- Retry-safe comment POSTs. The server stores the exact response jsonb against
-- an idempotency key so a flaky-network resubmit returns the original comment
-- instead of posting a second one. Service-role only; no client policies.

create table if not exists public.comment_idempotency (
  key text primary key,
  user_id text not null,
  response jsonb,
  created_at timestamptz not null default now()
);

alter table public.comment_idempotency enable row level security;
revoke all on public.comment_idempotency from anon, authenticated;

create or replace function public.claim_comment_idempotency(
  p_key text,
  p_user_id text
) returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare
  v_response jsonb;
begin
  if p_key is null or length(p_key) < 16 or length(p_key) > 128 then
    raise exception 'invalid idempotency key' using errcode = '22023';
  end if;
  insert into public.comment_idempotency (key, user_id)
  values (p_key, p_user_id)
  on conflict (key) do nothing;
  select response into v_response
  from public.comment_idempotency
  where key = p_key and user_id = p_user_id;
  return v_response;
end;
$$;

create or replace function public.finalize_comment_idempotency(
  p_key text,
  p_response jsonb
) returns void
language plpgsql
security definer
set search_path = public
as $$
begin
  update public.comment_idempotency set response = p_response where key = p_key;
end;
$$;

revoke all on function public.claim_comment_idempotency(text, text) from public;
revoke all on function public.finalize_comment_idempotency(text, jsonb) from public;
grant execute on function public.claim_comment_idempotency(text, text) to service_role;
grant execute on function public.finalize_comment_idempotency(text, jsonb) to service_role;
