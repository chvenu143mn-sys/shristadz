-- 202611080002 — CMS core (pages, content draft/published, versions, global settings, media)
--
-- Public visitors can only read PUBLISHED values (via get_published_content RPC).
-- Drafts, versions and settings are admin-only (service-role). No anonymous
-- writes anywhere. Layout/logic/authorization are intentionally NOT content.

-- Pages (registry + SEO shell)
create table if not exists public.cms_pages (
  id uuid primary key default gen_random_uuid(),
  slug text not null unique check (slug ~ '^[a-z0-9][a-z0-9/-]{0,120}$'),
  title text not null default '',
  description text,
  seo_title text,
  seo_description text,
  seo_og_title text,
  seo_og_description text,
  seo_og_image text,
  robots text not null default 'index,follow' check (robots in ('index,follow','noindex,nofollow','index,nofollow','noindex,follow')),
  is_active boolean not null default true,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

-- Content entries: draft + published column per key; page association optional.
create table if not exists public.cms_content (
  id uuid primary key default gen_random_uuid(),
  key text not null unique check (key ~ '^[a-z0-9][a-z0-9._-]{2,120}$'),
  page_id uuid references public.cms_pages(id) on delete set null,
  content_type text not null default 'text' check (content_type in ('text','textarea','image','link','richtext')),
  draft_value text not null default '',
  published_value text not null default '',
  description text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index if not exists cms_content_page_idx on public.cms_content (page_id);

-- Version history: one row per publication.
create table if not exists public.cms_versions (
  id uuid primary key default gen_random_uuid(),
  content_id uuid not null references public.cms_content(id) on delete cascade,
  previous_published text not null default '',
  published text not null default '',
  change_summary text,
  editor_id text,
  created_at timestamptz not null default now()
);
create index if not exists cms_versions_content_idx on public.cms_versions (content_id, created_at desc);

-- Global settings (site name, tagline, contact, social, default SEO, copyright…)
create table if not exists public.cms_global_settings (
  key text primary key check (key ~ '^[a-z0-9][a-z0-9._-]{2,80}$'),
  value text not null default '',
  description text,
  updated_at timestamptz not null default now()
);

-- Media library metadata (files themselves stay on Bunny/object storage)
create table if not exists public.cms_media (
  id uuid primary key default gen_random_uuid(),
  url text not null,
  alt text,
  media_type text not null default 'image' check (media_type in ('image','video','document')),
  filename text,
  uploaded_by text,
  created_at timestamptz not null default now()
);

-- RLS: public read of pages, media, and global settings; no writes.
alter table public.cms_pages enable row level security;
alter table public.cms_content enable row level security;
alter table public.cms_versions enable row level security;
alter table public.cms_global_settings enable row level security;
alter table public.cms_media enable row level security;

drop policy if exists cms_pages_read on public.cms_pages;
create policy cms_pages_read on public.cms_pages for select to anon, authenticated using (is_active);
drop policy if exists cms_media_read on public.cms_media;
create policy cms_media_read on public.cms_media for select to anon, authenticated using (true);
drop policy if exists cms_global_settings_read on public.cms_global_settings;
create policy cms_global_settings_read on public.cms_global_settings for select to anon, authenticated using (true);
-- cms_content and cms_versions: NO select policy for anon/authenticated —
-- drafts must never leak. Public reads go through the RPC below.

-- Public read path: returns published values only, for allowed keys.
create or replace function public.get_published_content(p_keys text[])
returns jsonb
language sql
stable
security definer
set search_path to 'public', 'pg_temp'
as $function$
  select coalesce(jsonb_object_agg(key, published_value) filter (where key is not null), '{}'::jsonb)
  from public.cms_content
  where key = any(p_keys);
$function$;

revoke all on function public.get_published_content(text[]) from public;
grant execute on function public.get_published_content(text[]) to anon, authenticated;

-- Admin write path: publish draft -> published + version snapshot + audit.
create or replace function public.publish_cms_content(
  p_content_id uuid,
  p_editor_id text,
  p_change_summary text default null
)
returns jsonb
language plpgsql
security definer
set search_path to 'public', 'pg_temp'
as $$
declare
  v_row record;
begin
  perform public.legal_require_admin(p_editor_id);
  select * into v_row from public.cms_content where id = p_content_id;
  if v_row.id is null then
    raise exception 'content not found';
  end if;
  if v_row.draft_value is null or btrim(v_row.draft_value) = '' then
    raise exception 'draft is empty — nothing to publish';
  end if;

  insert into public.cms_versions (content_id, previous_published, published, change_summary, editor_id)
  values (v_row.id, v_row.published_value, v_row.draft_value, p_change_summary, p_editor_id);

  update public.cms_content
  set published_value = draft_value, updated_at = now()
  where id = v_row.id;

  insert into admin_audit_log (admin_id, action, resource_type, resource_id, before, after, request_id)
  values (p_editor_id::uuid, 'PUBLISH_CMS_CONTENT', 'cms_content', v_row.id::text,
    jsonb_build_object('key', v_row.key, 'value', v_row.published_value),
    jsonb_build_object('key', v_row.key, 'value', v_row.draft_value, 'summary', p_change_summary),
    gen_random_uuid()::text);

  return jsonb_build_object('ok', true, 'contentId', v_row.id, 'key', v_row.key);
end;
$$;

revoke all on function public.publish_cms_content(uuid, text, text) from public;
grant execute on function public.publish_cms_content(uuid, text, text) to service_role;

-- Rollback: restore a previous published version (recorded as a new version).
create or replace function public.rollback_cms_content(
  p_content_id uuid,
  p_version_id uuid,
  p_editor_id text
)
returns jsonb
language plpgsql
security definer
set search_path to 'public', 'pg_temp'
as $$
declare
  v_row record;
  v_ver record;
begin
  perform public.legal_require_admin(p_editor_id);
  select * into v_row from public.cms_content where id = p_content_id;
  select * into v_ver from public.cms_versions where id = p_version_id and content_id = p_content_id;
  if v_row.id is null then raise exception 'content not found'; end if;
  if v_ver.id is null then raise exception 'version not found'; end if;

  if v_ver.published <> v_row.published_value then
    insert into public.cms_versions (content_id, previous_published, published, change_summary, editor_id)
    values (p_content_id, v_row.published_value, v_ver.published, 'rollback to ' || v_ver.id::text, p_editor_id);
  end if;

  update public.cms_content
  set published_value = v_ver.published, draft_value = v_ver.published, updated_at = now()
  where id = p_content_id;

  insert into admin_audit_log (admin_id, action, resource_type, resource_id, before, after, request_id)
  values (p_editor_id::uuid, 'ROLLBACK_CMS_CONTENT', 'cms_content', p_content_id::text,
    jsonb_build_object('key', v_row.key, 'value', v_row.published_value),
    jsonb_build_object('key', v_row.key, 'versionId', v_ver.id),
    gen_random_uuid()::text);

  return jsonb_build_object('ok', true, 'contentId', p_content_id, 'versionId', v_ver.id);
end;
$$;

revoke all on function public.rollback_cms_content(uuid, uuid, text) from public;
grant execute on function public.rollback_cms_content(uuid, uuid, text) to service_role;
