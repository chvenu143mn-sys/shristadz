# Backup & Disaster Recovery Runbook

> Owner: platform admin · Review cadence: quarterly · Last reviewed: 2026-08-30

## What we protect

| Asset | Where | Loss impact |
|---|---|---|
| Postgres DB (all tables) | Supabase | Catastrophic — user data, content metadata, audit logs |
| Auth identities | Supabase Auth | Catastrophic — nobody can log in |
| Video files | Bunny Stream library | High — content unavailable until re-upload or library restore |
| Image assets | Bunny Storage zone | Medium — avatars/category images |
| Edge config / env | Vercel + local `.env.local` | High — app misbehaves until restored |
| Code | GitHub | Low — everything is committed + pushed |

## RPO / RTO targets

- **RPO (max data loss window): 24 hours** — Supabase daily backups on the current plan.
- **RTO (max time to restore): 4 hours** — restore snapshot into a fresh project, repoint env vars, redeploy.

## Backup strategy (current state)

- **Supabase automated backups** run daily on the managed project (Dashboard → Database → Backups). Free tier: 7-day retention; Pro adds PITR. Verify the plan tier covers the retention you actually want.
- **Bunny Stream** keeps the encoded video library; original uploads live in the Stream storage zone. Bunny does not offer cross-account backup — export critical originals periodically if creator content becomes irreplaceable.
- **Code + migrations** are the source of truth for schema: `supabase/migrations/*.sql` in git. Any restore must replay migrations after restoring data.

## Restore drill (do this quarterly)

**Status: NOT YET PERFORMED — no successful restorable-backup evidence exists yet.** A backup you have never restored is a hypothesis, not a backup.

Required env: `DATABASE_URL` or `SUPABASE_DB_URL` (a direct Postgres connection to a disposable database). Optional local dependency: `pg` (`npm i --no-save pg`). Never point this at production.

```bash
node scripts/restore-drill.mjs \
  --source <path-to-backup.sql> \
  --tables User,Video \
  --output docs/ops/restore-drill-evidence.json
```

The runner creates a temporary schema, restores the SQL inside a transaction, compares row counts and full-row set equality for each named table, and **rolls back** before writing evidence. It writes `docs/ops/restore-drill-evidence.json` only after every check passes; a failed or partial drill never creates evidence. The default output path is the file above. Evidence includes `passed`, `verifiedAt` and per-table counts/sample result; it does **not** claim a whole-project restore or an incident recovery.

1. Export the latest automated backup into a local `.sql` file (Dashboard → Backups, or `pg_dump --data-only --inserts` from a verified source). The runner rejects `COPY ... FROM stdin` and any DDL/GRANT statements: this drill proves data restore into an existing schema, not schema recreation.
2. Run the command above against a disposable database. Use the exact table list you want proven; add tables in later drills. The table list must already exist in the target database schema; the runner clones each table's structure with `CREATE TABLE ... (LIKE public."..." INCLUDING ALL)` inside the temporary schema.
3. Confirm the evidence file exists and `passed: true`; if the command failed, there is no evidence and the drill did not pass.
4. Restore the same backup into a throwaway Supabase project (same region as production), replay migrations newer than the backup (`supabase db push` or apply SQL files in order), and verify login, feed, admin panel and playback manually.
5. Record the drill date + result in the table below only when steps 2–4 succeeded.

| Date | Restored to | Tables proven | Result | Issues found |
|---|---|---|---|---|
| — | — | — | NOT YET PERFORMED | — |

**Status note:** no drill has succeeded as of this document revision; `docs/ops/restore-drill-evidence.json` is generated only by a real run and is absent until then.

## Failure scenarios

### Supabase project down / corrupted
1. Open a Supabase support ticket immediately (status.supabase.com first to check for outage).
2. If corrupted: restore latest backup to a NEW project (do not overwrite production).
3. Update `NEXT_PUBLIC_SUPABASE_URL`, `NEXT_PUBLIC_SUPABASE_ANON_KEY`, `SUPABASE_SERVICE_ROLE_KEY`, `DATABASE_URL` on both Vercel projects (main + admin) and redeploy.
4. Users re-login (auth identities come from the restored backup; if auth is unrecoverable, trigger password reset emails).

### Bunny Stream down
1. Playback degrades but the app still works — communicate via status page.
2. If a specific video fails: re-check `getStreamVideo(guid)`; the webhook marks `error_message` when encode looks finished but the asset is missing.
3. If the library is lost: contact Bunny support for library-level restore. Original uploads cannot be recovered from our side — creators must re-upload.

### Vercel down
1. Nothing to restore — Vercel fails over transparently. Communicate via status page.
2. Verify status.vercel.com; if prolonged, consider a static "we'll be back" page on another host.

### Bad deploy
1. Vercel dashboard → Deployments → last good deployment → **Promote to Production** (instant rollback).
2. If a migration caused it, apply the inverse migration BEFORE rolling back code (data first, code second).

### Secret leak
1. Rotate the leaked key at the provider (Supabase/Bunny/Upstash/Vercel) — do this first, investigate second.
2. Update the new key in Vercel env for both projects, redeploy.
3. Check `security_events` + `admin_audit_log` for abuse during the exposure window.
4. Post-mortem in `docs/ops/incident-log.md`.
