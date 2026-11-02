# Typed Supabase clients — complete

Status: **landed 2026-10-16.** Both typechecks clean, 827 + 120 tests passing,
`verify:lib-fork` 0 drifted, visual 12/12.

## What exists

- `src/types/database.types.ts` — generated from the live schema, committed and kept
  in sync by hand for now.
- `apps/admin/src/types/database.types.ts` — byte-identical copy. Required because the
  admin app's tsconfig maps `@/*` to its own `src/*`, and a cross-app
  `../../../src/...` import would read outside the admin build root (see DEBT-003).

**These files are currently inert.** Nothing imports them, so they cost nothing at
build time and lose nothing. They are the input to the work below.

## The change

Add the schema type to the three client factories in BOTH lib trees:

```ts
// src/lib/supabase/{admin,client,server}.ts + apps/admin copies
import type { Database } from "@/types/database.types";
createSupabaseClient<Database>(...)   // and createBrowserClient / createServerClient
```

Both trees must change together or `npm run verify:lib-fork` blocks the commit.

## Why it is not a small change

Applying it surfaces **168 type errors** — 133 in the main app, 35 in the admin app,
across roughly 60 files. Most are one of two shapes:

1. **`null` passed where the generated type says `string | undefined`.** Supabase
   marks an RPC argument that has a SQL `default` as *optional*, not *nullable*, so
   explicitly sending `null` no longer typechecks. Sending nothing instead lets
   Postgres apply its default — identical behaviour. Mechanical, but repeated ~90
   times.
2. **RPC return values typed as `Json`**, so `.videos`, `.nextCursor`, `.ok` etc. are
   no longer reachable properties. Each needs the real return type threaded through,
   or a narrow cast at the boundary. This is the bulk of the work and the part worth
   doing properly rather than by casting `as any`.

## Real bugs this surfaced — fix these regardless

These are **runtime** defects, not typing noise. They were invisible while the client
was untyped. Each deserves its own failing test.

| File | Finding |
|---|---|
| `src/lib/entitlements.ts:135` | `creatorApprovalRequired` compares `AppSetting.value` (typed `string \| undefined`) against `true`. If the column is ever text rather than jsonb, **every creator is locked out** — the gate fails closed. |
| `src/app/api/cohorts/d7/route.ts` | Selects `userId` from `interaction_events`; **that column does not exist**. |
| `src/app/api/landing-tests/route.ts` | Selects `views` from `landing_tests`; **that column does not exist**. |
| `src/app/api/users/[id]/purge/route.ts` | Deletes/selects `user_id` on `interaction_events`; **that column does not exist**. |
| `src/app/api/events/batch/route.ts`, `src/app/feed/page.tsx` | Calls RPC `record_events_batch_trusted`; **no such function is in the schema**. Migrations only define `record_events_batch`. |

The last one matters most: if that RPC genuinely does not exist, every batched
analytics event is failing at runtime. Confirm against `pg_proc` before assuming.

## Suggested order of work

Landed 2026-10-16 in this order:

1. Runtime bugs fixed on their own, with tests (prior commit).
2. `<Database>` applied in both trees; typecheck green.
3. `null` → omitted-argument errors cleared (mechanical).
4. `Json` return-type errors cleared with structural narrowing, never `as any`.

Two judgment calls worth knowing:

- `record_events_batch_trusted` was missing from the generated types (types
  postdate the migration). Added surgically to both copies — byte-identical —
  instead of a full regeneration, which would have produced diff noise across
  the whole file. Next full regeneration will absorb it.
- `video_visibility_ok(p_video)` callers pass `null` viewers and (in the dupes
  path) a 5-column row. Both verified against the live function body: it reads
  exactly `status, deletedAt, creatorId, audience` and tolerates null viewers.
  `audience` was ADDED to the dupes candidate select — previously it nulled out,
  and `coalesce(null, 'everyone')` treated followers-only videos as public in
  that path. That was a real visibility-weakening, fixed as part of this work.
- Admin `AppSetting` upserts now send `id: key` (deterministic, stable across
  repeated upserts; nothing reads `AppSetting.id`). Admin `CmsPage` inserts now
  send `updatedAt`. Both columns are NOT NULL without defaults — first-writes
  previously failed.

Do not merge 2-4 without 1: the compiler will keep flagging the same broken queries
and it is tempting to "fix" them with casts instead of fixing them.