-- 202610040001_creator_upload_gate.sql
-- Turns ON the creator approval gate that 202609160003 shipped dormant.
-- From here gateVideoUpload() rejects any uploader whose User.role is not
-- CREATOR/ADMIN (isApprovedCreator widened to isCreatorRole in the same
-- release) — "only creators upload" enforced at the API, not just the nav.
-- Spec: docs/superpowers/specs/2026-10-04-creator-upload-gate-design.md
--
-- Rollback:
--   update public."AppSetting" set value = 'false' where key = 'creator_approval_required';

insert into public."AppSetting" (id, key, value)
values (gen_random_uuid()::text, 'creator_approval_required', 'true')
on conflict (key) do update set value = excluded.value;
