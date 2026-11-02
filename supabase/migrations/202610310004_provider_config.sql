-- 202610310004_provider_config.sql
--
-- Provider configuration flags + a secret-safe configuration health function.
--
-- IMPORTANT: this migration seeds NO credentials. The FCM service-account
-- private key belongs in Supabase Edge Function secrets (Deno.env), not in
-- app_setting and never in the repository (spec Part 7).
--
-- Only two non-secret switches live here so the native path can be enabled
-- without a code deploy, and so a missing configuration is visible in health
-- checks rather than failing silently at send time.
--
-- NOTE: `fcm_enabled` is a real gate, not just a health-check input. The sender
-- reads it on every invocation and skips the native leg unless it is exactly
-- 'true'. It began life as a value only notification_configuration_health()
-- consulted — reported but never enforced — which made "turn native push off"
-- a switch that did nothing. Keep it read at the send site; a stored toggle
-- that nothing enforces is worse than no toggle, because it looks like one.
--
-- Forward-only and idempotent: safe to re-run.
--
-- Rollback: delete the two app_setting rows seeded below.

insert into public.app_setting (key, value, updated_at)
values ('fcm_enabled', 'false', now())
on conflict (key) do nothing;

insert into public.app_setting (key, value, updated_at)
values ('fcm_project_id', '', now())
on conflict (key) do nothing;

-- ── Configuration health (never returns secret material) ────────────────
-- Returns only booleans and non-sensitive identifiers so it is safe to expose
-- through an authed admin endpoint (spec Part 18/Part 15 "no secrets").
create or replace function public.notification_configuration_health()
returns jsonb
language plpgsql
stable
security definer
set search_path to 'public'
as $function$
declare
  v_vapid_public boolean;
  v_edge_url boolean;
  v_dispatch_secret boolean;
  v_fcm_enabled boolean;
  v_fcm_project boolean;
begin
  select exists (select 1 from public.app_setting where key = 'vapid_public_key' and coalesce(value, '') <> '')
    into v_vapid_public;
  select exists (select 1 from public.app_setting where key = 'edge_send_push_url' and coalesce(value, '') <> '')
    into v_edge_url;
  select exists (select 1 from public.app_setting where key = 'push_dispatch_secret' and coalesce(value, '') <> '')
    into v_dispatch_secret;
  select coalesce((select value from public.app_setting where key = 'fcm_enabled'), 'false') = 'true'
    into v_fcm_enabled;
  select exists (select 1 from public.app_setting where key = 'fcm_project_id' and coalesce(value, '') <> '')
    into v_fcm_project;

  return jsonb_build_object(
    'webPush', jsonb_build_object(
      'vapidConfigured', v_vapid_public,
      'dispatchUrlConfigured', v_edge_url,
      'dispatchSecretConfigured', v_dispatch_secret,
      'healthy', v_vapid_public and v_edge_url and v_dispatch_secret
    ),
    'nativeFcm', jsonb_build_object(
      'enabled', v_fcm_enabled,
      -- The private key lives in Edge Function secrets and cannot be observed
      -- from SQL. Verification happens in the sender at call time.
      'projectConfigured', v_fcm_project,
      'credentialsLocation', 'edge-function-secrets',
      'healthy', v_fcm_enabled and v_fcm_project
    ),
    'activeSubscriptions', (select count(*) from public.push_subscriptions where revoked_at is null),
    'activeDevices', (select count(*) from public.device_registrations where revoked_at is null and status = 'active'),
    'checkedAt', now()
  );
end;
$function$;

comment on function public.notification_configuration_health is
  'Reports which notification providers are configured, as booleans only. Never returns key material.';

revoke all on function public.notification_configuration_health() from public, anon, authenticated;
grant execute on function public.notification_configuration_health() to service_role;
