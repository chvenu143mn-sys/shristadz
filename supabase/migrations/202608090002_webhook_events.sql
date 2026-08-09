-- Webhook event log / dead-letter queue (Supabase-only table, not Prisma-modeled).
-- RLS enabled with no policies: only the service-role client (server code) can read/write,
-- same pattern as AdminPromotionRequest / admin_audit_log.

create table if not exists webhook_events (
  id uuid primary key default gen_random_uuid(),
  source text not null,
  payload jsonb not null,
  error_message text,
  resolved boolean not null default false,
  created_at timestamptz not null default now()
);

create index if not exists webhook_events_created_at_idx
  on webhook_events (created_at desc);

alter table webhook_events enable row level security;
