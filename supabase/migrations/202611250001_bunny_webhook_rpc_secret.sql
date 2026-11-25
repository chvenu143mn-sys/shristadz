-- Bunny webhook least privilege: the public webhook no longer needs the
-- service-role key. A hashed proof is checked INSIDE a definer RPC, so the
-- broad credentials never leave server-only billing code.
--
-- Apply order:
--   1. apply this migration (SQL editor / MCP)
--   2. insert the proof row: scripts/set-bunny-webhook-secret.mjs
-- The webhook fails closed until step 2 is done. This is intentional.

create extension if not exists pgcrypto with schema extensions;

create table if not exists public.bunny_webhook_secrets (
  name text primary key,
  sha256 text not null check (sha256 ~ '^[0-9a-f]{64}$')
);

alter table public.bunny_webhook_secrets enable row level security;
revoke all on public.bunny_webhook_secrets from anon, authenticated;
-- No policies: only the definer function below can read this table.

create or replace function public.apply_bunny_transcode_event(
  p_rpc_secret text,
  p_guid text,
  p_fingerprint text,
  p_payload jsonb,
  p_error_message text,
  p_resolved boolean,
  p_broken boolean
) returns jsonb
language plpgsql
security definer
set search_path = public, extensions
as $$
declare
  v_hash text;
  v_owner uuid;
begin
  if p_rpc_secret is null or length(p_rpc_secret) < 16 then
    raise exception 'unauthorized' using errcode = '42501';
  end if;
  select sha256 into v_hash from public.bunny_webhook_secrets where name = 'bunny-webhook';
  if v_hash is null then
    raise exception 'webhook secret is not configured' using errcode = '42501';
  end if;
  if encode(extensions.digest(p_rpc_secret, 'sha256'), 'hex') <> v_hash then
    raise exception 'unauthorized' using errcode = '42501';
  end if;
  if p_guid is null or p_fingerprint is null then
    raise exception 'invalid event' using errcode = '22023';
  end if;

  begin
    insert into public.webhook_events (source, payload, fingerprint, error_message, resolved)
    values ('bunny', p_payload, p_fingerprint, p_error_message, p_resolved);
  exception when unique_violation then
    return jsonb_build_object('journaled', false, 'reason', 'duplicate');
  end;

  -- Compensation runs only for a definitively broken asset, and only on the
  -- delivery that actually created the journal row.
  if p_broken then
    update public."Video"
       set status = 'REMOVED'
     where status = 'PENDING'
       and "videoUrl" like '%' || p_guid || '%';

    select "userId" into v_owner from public."VideoUpload" where guid = p_guid limit 1;
    if v_owner is not null then
      perform public.release_video_upload(v_owner);
      insert into public."Notification" ("id", "userId", "type", "title", "body")
      values (
        gen_random_uuid(),
        v_owner,
        'MODERATION',
        'Video processing failed',
        'Your video could not be processed. Your upload slot was refunded - please try uploading again.'
      );
    end if;
  end if;

  return jsonb_build_object('journaled', true, 'compensated', p_broken);
end;
$$;

revoke all on function public.apply_bunny_transcode_event(text, text, text, jsonb, text, boolean, boolean) from public;
grant execute on function public.apply_bunny_transcode_event(text, text, text, jsonb, text, boolean, boolean) to anon, authenticated;
