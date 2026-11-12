-- 202611120003 — Corrective: contract/transaction decision columns.
--
-- The v2 consent migration (202611090005, hand-applied) created the ledger,
-- notices, and category-aware RPCs, but never added the decision columns that
-- accept_legal_version / reject_legal_policy write to on
-- user_agreement_acceptances. Without them those RPCs fail at runtime
-- ("column ... does not exist") — contract acceptance is broken in production.
--
-- This is additive and backfills existing acceptance rows as ACCEPTED at
-- their original accepted_at time (which is exactly what they were).

alter table public.user_agreement_acceptances
  add column if not exists decision text not null default 'ACCEPTED'
    check (decision = any (array['ACCEPTED','DECLINED'])),
  add column if not exists decided_at timestamptz not null default now(),
  add column if not exists service text,
  add column if not exists content_hash text;

-- Backfill: every historical row was an acceptance.
update public.user_agreement_acceptances
   set decided_at = coalesce(decided_at, accepted_at)
 where decided_at is null;
