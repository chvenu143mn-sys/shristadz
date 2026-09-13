-- 20260913120000_product_questions.sql
-- QA-1b (audit 2026-09-13): the Product Q&A feature ships client-side and
-- server-side (src/features/products/ProductQA.tsx, /api/products/[id]/questions)
-- but the backing table was never provisioned — every request returned
-- PGRST205 and the fallback guard didn't match PostgREST's error dialect,
-- producing a hard 500 on every product page load.
-- This provisions the table with RLS. Apply via Supabase SQL editor / MCP.
-- NOT safe for prisma db push (unmodeled table).

create table if not exists public.product_questions (
  id text primary key default gen_random_uuid()::text,
  "productId" text not null references public."ProductLink"("id") on delete cascade,
  "userId" text not null references public."User"("id") on delete cascade,
  question text not null check (char_length(question) between 5 and 500),
  answer text,
  "createdAt" timestamptz not null default now()
);

create index if not exists idx_product_questions_product
  on public.product_questions("productId", "createdAt" desc);

-- Username is joined client-side from the row payload; keep a denormalized
-- copy so the GET response stays stable even if profiles are purged.
alter table public.product_questions
  add column if not exists username text;

alter table public.product_questions
  enable row level security;

-- Anyone can read questions + answers on a product (public commerce surface).
create policy "product_questions readable by everyone"
  on public.product_questions for select
  to anon, authenticated
  using (true);

-- Authenticated users may ask; rows are tied to their own uid.
create policy "product_questions insert own row"
  on public.product_questions for insert
  to authenticated
  with check (auth.uid()::text = "userId");

-- Only the product owner's creator may answer; nobody edits questions.
create policy "product_questions answer by creator"
  on public.product_questions for update
  to authenticated
  using (
    auth.uid()::text = (
      select v."creatorId" from public."ProductLink" pl
      join public."Video" v on v."id" = pl."videoId"
      where pl."id" = "productId"
    )
  )
  with check (
    auth.uid()::text = (
      select v."creatorId" from public."ProductLink" pl
      join public."Video" v on v."id" = pl."videoId"
      where pl."id" = "productId"
    )
  );

-- Authors may delete their own questions; creators may delete on their products.
create policy "product_questions delete own or creator"
  on public.product_questions for delete
  to authenticated
  using (
    auth.uid()::text = "userId"
    or auth.uid()::text = (
      select v."creatorId" from public."ProductLink" pl
      join public."Video" v on v."id" = pl."videoId"
      where pl."id" = "productId"
    )
  );
