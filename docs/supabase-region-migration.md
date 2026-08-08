# Supabase Region Migration: Seoul (ap-northeast-2) → Mumbai (ap-south-1)

Why: all DB-touching API calls pay India→Seoul (~150ms) today. Moving Supabase to
Mumbai and co-locating Vercel Functions + Upstash there cuts that to ~30ms.

Current state (verified 2026-08-08):
- 8 users, all email/password (no Google identities — OAuth provider may still be enabled in auth settings)
- 13 sessions, 1 video, 7 categories, 0 storage buckets
- No Supabase CLI / psql locally — Docker is used for dump/restore

## Prerequisites
1. Dashboard (dashboard.supabase.com) → New project
   - Region: Southeast Asia (Mumbai) ap-south-1
   - DB password: generate + SAVE IT (needed for restore; cannot be recovered later)
2. Copy the new project ref (URL like `https://<NEW-REF>.supabase.co`)

## Step 1 — Dump old DB (Docker)
Old project ref: `haftbxkpnopgnprexgyw` (from `.env.local`)

```powershell
docker run --rm -v "${PWD}:/backup" -e PGPASSWORD="<OLD-DB-PASSWORD>" postgres:16-alpine pg_dump -h db.haftbxkpnopgnprexgyw.supabase.co -U postgres -d postgres --no-owner --no-privileges -Fc -f /backup/supabase-dump.dump
```

## Step 2 — Restore into new project
```powershell
docker run --rm -v "${PWD}:/backup" -e PGPASSWORD="<NEW-DB-PASSWORD>" postgres:16-alpine pg_restore -h db.<NEW-REF>.supabase.co -U postgres -d postgres --no-owner --no-privileges /backup/supabase-dump.dump
```
Carries everything: schema, RLS policies, functions (create_upload_session, publish_video,
increment_views_batch, set_admin_by_token, update_profile), users, sessions, admin flags,
audit logs. Storage schema metadata included (empty anyway — 0 buckets).

## Step 3 — Re-apply service_role grants (not carried by dump)
Run against the NEW project (SQL editor or MCP `apply_migration`):
```sql
GRANT SELECT, INSERT, UPDATE, DELETE ON ALL TABLES IN SCHEMA public TO service_role;
GRANT SELECT, INSERT, UPDATE, DELETE ON ALL TABLES IN SCHEMA public TO authenticated; -- if needed
GRANT USAGE, SELECT ON ALL SEQUENCES IN SCHEMA public TO service_role;
```
Matches the original `grant_service_role_admin_tables` migration.

## Step 4 — Auth settings (dashboard, manual)
- Copy any customized email templates / SMTP settings / redirect URLs from old project
  (Project Settings → Auth → Email Templates, Redirect URLs, Providers)
- Google OAuth (if enabled): add new callback URL in Google Cloud Console:
  `https://<NEW-REF>.supabase.co/auth/v1/callback`

## Step 5 — Update env vars
Files (NOT committed to git — secret values):
- `.env.local` (main app): NEXT_PUBLIC_SUPABASE_URL, NEXT_PUBLIC_SUPABASE_ANON_KEY,
  SUPABASE_SERVICE_ROLE_KEY, DATABASE_URL (Prisma direct string)
- `apps/admin/.env.local`: NEXT_PUBLIC_SUPABASE_URL, NEXT_PUBLIC_SUPABASE_ANON_KEY,
  SUPABASE_SERVICE_ROLE_KEY

Vercel dashboard (both projects `shristadz` + `shristadz-ti2y`):
Project Settings → Environment Variables → update same vars (all environments).

## Step 6 — Regions
- Vercel: Project Settings → Functions → Region → Mumbai, India (South) ap-south-1 (bom1)
- Upstash: create Redis DB in Mumbai (ap-south-1) → set UPSTASH_REDIS_REST_URL/TOKEN in
  both Vercel projects + both .env.local files

## Step 7 — Deploy & verify
1. Trigger redeploy: push any commit (WIP exists) or Vercel → Deployments → Redeploy
2. Verify on main site: login as admin (chvenu143mn@gmail.com), feed loads video,
   like/comment work, upload flow works (TUS + publish)
3. Verify admin app (admin.getnayi.com or :3001): login, dashboard loads, video moderation
4. Verify rate limiting active: spam a like → expect 429 after limit (Upstash-backed)

## Step 8 — Old project
- Keep for 24–48h, then delete from dashboard (Settings → Danger zone → Delete project)
- Old project keeps billing only while it exists; delete = stop paying

## Risks / notes
- New project = new JWT secret. Old anon/service_role keys FAIL against the new project
  (401 everywhere) until env vars are updated in BOTH Vercel projects + both .env.local files.
- Sessions do NOT survive: refresh tokens are signed by the old project's JWT secret, so
  all users are logged out after the switch and must sign in again (8 dev users — fine).
  Verify login immediately after redeploy.
- Auth schema drift: pg_dump carries the old auth schema; if the new platform version
  differs, login may fail — first verification step is a real login.
- service_role grants must be re-applied (Step 3) or admin app returns 500s.
- Zero downtime: old project stays live until env switch; switch is instant on redeploy.
- Rollback is instant: point env vars back to old ref + redeploy. Old project untouched
  until Step 8.
