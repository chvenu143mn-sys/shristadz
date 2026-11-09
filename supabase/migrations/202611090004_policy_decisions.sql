-- 202611090004 — Per-policy decisions (Accept / Reject / Save) for every legal
-- document, including the cookie/tracking policy. The existing
-- user_agreement_acceptances table becomes a *decision* record: ACCEPTED or
-- REJECTED, per latest version, upserted by the same unique key.

-- 1. Decision columns on the acceptance/decision table.
alter table public.user_agreement_acceptances
  add column if not exists decision text not null default 'ACCEPTED'
    check (decision in ('ACCEPTED', 'REJECTED')),
  add column if not exists decided_at timestamptz not null default now();

-- 2. accept_legal_version now records/overwrites the decision to ACCEPTED
-- (idempotent upsert, same guards as before). Rejections are handled by
-- reject_legal_policy below.
create or replace function public.accept_legal_version(
  p_document_id uuid,
  p_version_id uuid,
  p_source text default 'OTHER',
  p_acceptance_method text default 'BUTTON'
)
returns jsonb
language plpgsql
security definer
set search_path to 'public', 'pg_temp'
as $$
declare
  v_uid text := auth.uid()::text;
  v_role text;
  v_doc record;
  v_version record;
  v_result boolean;
begin
  if v_uid is null or v_uid = '' then
    raise exception 'unauthenticated';
  end if;

  select role into v_role from "User" where id = v_uid;

  select * into v_version from legal_document_versions where id = p_version_id;
  if v_version.id is null or v_version.document_id is distinct from p_document_id then
    raise exception 'invalid version';
  end if;
  if v_version.status <> 'PUBLISHED' or (v_version.effective_at is not null and v_version.effective_at > now()) then
    raise exception 'version is not in effect';
  end if;

  select * into v_doc from legal_documents where id = p_document_id;
  if v_doc.id is null or not v_doc.is_active or not v_doc.requires_acceptance then
    raise exception 'document is not accepting agreements';
  end if;
  if not public.legal_audience_matches(v_doc.audience, v_role) then
    raise exception 'document does not apply to this account';
  end if;

  insert into user_agreement_acceptances (user_id, document_id, document_version_id, source, acceptance_method, ip_address, decision, decided_at)
  select v_uid, p_document_id, p_version_id,
         case when p_source = any (array['SIGNUP','ONBOARDING','POPUP','SETTINGS','UPLOAD','ADMIN','OTHER']) then p_source else 'OTHER' end,
         case when p_acceptance_method = any (array['CHECKBOX','BUTTON','LINK','API','OTHER']) then p_acceptance_method else 'BUTTON' end,
         nullif(current_setting('request.headers', true), ''),
         'ACCEPTED', now()
  on conflict (user_id, document_version_id) do update set
    decision = 'ACCEPTED',
    source = excluded.source,
    acceptance_method = excluded.acceptance_method,
    ip_address = excluded.ip_address,
    decided_at = excluded.decided_at
  returning true into v_result;

  update legal_reacceptance_requirements
  set status = 'COMPLETED', completed_at = now()
  where user_id = v_uid and required_version_id = p_version_id and status = 'PENDING';

  update legal_update_notifications
  set status = 'OPENED', opened_at = now()
  where user_id = v_uid and document_version_id = p_version_id
    and channel = 'IN_APP' and status in ('PENDING','SENT','DELIVERED');

  insert into "AuditLog" (id, "userId", action, entity, "entityId", metadata, "createdAt")
  values (gen_random_uuid()::text, v_uid, 'ACCEPT_LEGAL', 'legal_document_versions', p_version_id::text,
    jsonb_build_object('documentId', p_document_id, 'slug', v_doc.slug, 'version', v_version.version, 'source', p_source),
    current_timestamp);

  return jsonb_build_object('ok', true, 'documentId', p_document_id, 'versionId', p_version_id, 'decision', 'ACCEPTED');
end;
$$;

revoke all on function public.accept_legal_version(uuid, uuid, text, text) from public;
grant execute on function public.accept_legal_version(uuid, uuid, text, text) to authenticated, service_role;

-- 3. reject_legal_policy — record an explicit rejection for a policy version.
-- Same guards as accept. For required documents the UI keeps the accept-wall;
-- this still persists the saved rejection so the user's choice is on record.
create or replace function public.reject_legal_policy(
  p_document_id uuid,
  p_version_id uuid,
  p_source text default 'OTHER',
  p_acceptance_method text default 'BUTTON'
)
returns jsonb
language plpgsql
security definer
set search_path to 'public', 'pg_temp'
as $$
declare
  v_uid text := auth.uid()::text;
  v_role text;
  v_doc record;
  v_version record;
begin
  if v_uid is null or v_uid = '' then
    raise exception 'unauthenticated';
  end if;

  select role into v_role from "User" where id = v_uid;

  select * into v_version from legal_document_versions where id = p_version_id;
  if v_version.id is null or v_version.document_id is distinct from p_document_id then
    raise exception 'invalid version';
  end if;
  if v_version.status <> 'PUBLISHED' or (v_version.effective_at is not null and v_version.effective_at > now()) then
    raise exception 'version is not in effect';
  end if;

  select * into v_doc from legal_documents where id = p_document_id;
  if v_doc.id is null or not v_doc.is_active or not v_doc.requires_acceptance then
    raise exception 'document is not accepting agreements';
  end if;
  if not public.legal_audience_matches(v_doc.audience, v_role) then
    raise exception 'document does not apply to this account';
  end if;

  insert into user_agreement_acceptances (user_id, document_id, document_version_id, source, acceptance_method, ip_address, decision, decided_at)
  select v_uid, p_document_id, p_version_id,
         case when p_source = any (array['SIGNUP','ONBOARDING','POPUP','SETTINGS','UPLOAD','ADMIN','OTHER']) then p_source else 'OTHER' end,
         case when p_acceptance_method = any (array['CHECKBOX','BUTTON','LINK','API','OTHER']) then p_acceptance_method else 'BUTTON' end,
         nullif(current_setting('request.headers', true), ''),
         'REJECTED', now()
  on conflict (user_id, document_version_id) do update set
    decision = 'REJECTED',
    source = excluded.source,
    acceptance_method = excluded.acceptance_method,
    ip_address = excluded.ip_address,
    decided_at = excluded.decided_at;

  insert into "AuditLog" (id, "userId", action, entity, "entityId", metadata, "createdAt")
  values (gen_random_uuid()::text, v_uid, 'REJECT_LEGAL', 'legal_document_versions', p_version_id::text,
    jsonb_build_object('documentId', p_document_id, 'slug', v_doc.slug, 'version', v_version.version, 'source', p_source),
    current_timestamp);

  return jsonb_build_object('ok', true, 'documentId', p_document_id, 'versionId', p_version_id, 'decision', 'REJECTED');
end;
$$;

revoke all on function public.reject_legal_policy(uuid, uuid, text, text) from public;
grant execute on function public.reject_legal_policy(uuid, uuid, text, text) to authenticated, service_role;

-- 4. get_my_legal_status — recognise REJECTED decisions. A rejected required
-- document stays visible to the UI as required (accept-wall), while a rejected
-- optional document stops being asked.
create or replace function public.get_my_legal_status()
returns jsonb
language plpgsql
security definer
set search_path TO 'public', 'pg_temp'
as $$
declare
  v_uid text := auth.uid()::text;
  v_role text;
  v_docs jsonb;
  v_reqs jsonb;
  v_notifs jsonb;
begin
  if v_uid is null or v_uid = '' then
    return null;
  end if;

  select role into v_role from "User" where id = v_uid;
  if v_role is null then
    return null;
  end if;

  select coalesce(jsonb_agg(q.doc order by q.order_by), '[]'::jsonb)
  into v_docs
  from (
    select jsonb_build_object(
      'documentId', d.id,
      'slug', d.slug,
      'title', d.title,
      'documentType', d.document_type,
      'audience', d.audience,
      'isRequired', d.is_required,
      'requiresAcceptance', d.requires_acceptance,
      'defaultReacceptanceBehavior', d.default_reacceptance_behavior,
      'latestVersionId', v.id,
      'latestVersion', v.version,
      'latestSeverity', v.change_severity,
      'status',
        case
          when not coalesce(public.legal_audience_matches(d.audience, v_role), false) then 'NOT_APPLICABLE'
          when v.id is null then 'NOT_ACCEPTED'
          when exists (
            select 1 from user_agreement_acceptances a
            where a.user_id = v_uid and a.document_version_id = v.id and a.decision = 'ACCEPTED'
          ) then 'CURRENT'
          when exists (
            select 1 from legal_reacceptance_requirements r
            where r.user_id = v_uid and r.required_version_id = v.id and r.status = 'PENDING'
          ) then 'REACCEPTANCE_REQUIRED'
          when exists (
            select 1 from user_agreement_acceptances a
            where a.user_id = v_uid and a.document_version_id = v.id and a.decision = 'REJECTED'
          ) then 'REJECTED'
          else 'NOT_ACCEPTED'
        end
    ) doc,
    row_number() over (order by d.slug) as order_by
    from legal_documents d
    left join lateral (
      select vv.id, vv.version, vv.change_severity from legal_document_versions vv
      where vv.document_id = d.id
        and vv.status = 'PUBLISHED'
        and (vv.effective_at is null or vv.effective_at <= now())
      order by vv.major_version desc, vv.minor_version desc
      limit 1
    ) v on true
    where d.is_active = true and d.requires_acceptance = true
  ) q;

  select coalesce(jsonb_agg(q.r order by q.created_at), '[]'::jsonb)
  into v_reqs
  from (
    select jsonb_build_object(
      'id', req.id,
      'versionId', req.required_version_id,
      'documentId', d.id,
      'slug', d.slug,
      'title', d.title,
      'version', vv.version,
      'changeSeverity', vv.change_severity,
      'status', req.status,
      'createdAt', req.created_at
    ) r,
    req.created_at
    from legal_reacceptance_requirements req
    join legal_document_versions vv on vv.id = req.required_version_id
    join legal_documents d on d.id = vv.document_id
    where req.user_id = v_uid and req.status = 'PENDING'
      and vv.status = 'PUBLISHED'
      and (vv.effective_at is null or vv.effective_at <= now())
      and exists (
        select 1 from user_agreement_acceptances pa
        join legal_document_versions pv on pv.id = pa.document_version_id
        where pa.user_id = v_uid and pv.document_id = d.id and pa.decision = 'ACCEPTED'
      )
    order by req.created_at
  ) q;

  select coalesce(jsonb_agg(q.n order by q.created_at), '[]'::jsonb)
  into v_notifs
  from (
    select jsonb_build_object(
      'id', n.id,
      'versionId', n.document_version_id,
      'documentId', d.id,
      'slug', d.slug,
      'title', d.title,
      'channel', n.channel,
      'status', n.status,
      'createdAt', n.created_at
    ) n,
    n.created_at
    from legal_update_notifications n
    join legal_document_versions vv on vv.id = n.document_version_id
    join legal_documents d on d.id = vv.document_id
    where n.user_id = v_uid and n.channel = 'IN_APP' and n.status in ('PENDING','SENT','DELIVERED')
      and vv.status = 'PUBLISHED'
      and (vv.effective_at is null or vv.effective_at <= now())
      and exists (
        select 1 from user_agreement_acceptances pa
        join legal_document_versions pv on pv.id = pa.document_version_id
        where pa.user_id = v_uid and pv.document_id = d.id and pa.decision = 'ACCEPTED'
      )
    order by n.created_at
  ) q;

  return jsonb_build_object(
    'documents', v_docs,
    'pendingRequirements', v_reqs,
    'pendingNotifications', v_notifs,
    'hasBlockingReacceptance', coalesce((
      select exists (
        select 1 from legal_reacceptance_requirements req
        join legal_document_versions vv on vv.id = req.required_version_id
        join legal_documents d on d.id = vv.document_id
        where req.user_id = v_uid and req.status = 'PENDING'
          and d.default_reacceptance_behavior = 'BLOCK'
          and vv.status = 'PUBLISHED'
          and (vv.effective_at is null or vv.effective_at <= now())
          and exists (
            select 1 from user_agreement_acceptances pa
            join legal_document_versions pv on pv.id = pa.document_version_id
            where pa.user_id = v_uid and pv.document_id = d.id and pa.decision = 'ACCEPTED'
          )
      )
    ), false)
  );
end;
$$;

revoke all on function public.get_my_legal_status() from anon, public;
grant execute on function public.get_my_legal_status() to authenticated, service_role;
