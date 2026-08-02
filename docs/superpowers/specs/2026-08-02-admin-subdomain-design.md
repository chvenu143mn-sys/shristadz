# Design: Separate Admin Panel onto admin.getnayi.com

**Date:** 2026-08-02
**Status:** Approved
**Decision:** Split the admin panel out of the main app into a standalone Next.js app deployed to `admin.getnayi.com`, served as a second Vercel project from the same repo.

## Problem

The admin panel currently lives inside the main app at `/admin` (24 pages under `src/app/admin/`, plus `src/components/admin/`). It shares the app's middleware, build, and deployment. The user wants it as a separate website on a subdomain so the two surfaces deploy and evolve independently.

## Constraints (from Q&A)

- Subdomain approach: `admin.getnayi.com` (user has a custom domain already on Vercel).
- Two Vercel projects from ONE repo (no separate repo, no full monorepo/workspace restructure).
- Old `/admin*` routes removed from the main app; old links redirect to the subdomain.
- Admin app has its own login page at the subdomain root (`/login`), using the same Supabase auth (email/password + Google) and the same Supabase project. Non-admins bounced to the main site.

## Architecture

### Repo layout (light monorepo)

```
/                               <- main app -> getnayi.com (Root Directory = /)
  src/app/(main)/...            <- public app (untouched)
  src/app/api/...               <- REST API (untouched)
  src/middleware.ts             <- admin entries removed; /admin* rewrites to subdomain
apps/admin/                     <- NEW standalone app -> admin.getnayi.com (Root Directory = apps/admin)
  package.json                  <- next, react, react-dom, supabase, lucide-react, tailwind, clsx, tailwind-merge, class-variance-authority, motion (only what admin uses)
  next.config.ts
  tsconfig.json                 <- "@/*" -> "./src/*"
  postcss.config.mjs
  tailwind.config.ts            <- same design tokens (locked dark)
  src/app/globals.css           <- copied from main app
  src/app/layout.tsx            <- root layout (black bg, tokens, font stack)
  src/app/page.tsx              <- redirect -> /dashboard
  src/app/login/page.tsx        <- admin login (moved from /admin/login)
  src/app/(panel)/layout.tsx    <- sidebar + topbar (moved, code unchanged)
  src/app/(panel)/page.tsx      <- redirect -> /dashboard
  src/app/(panel)/<section>/page.tsx   <- all 24 pages, moved, paths unchanged (dashboard, users, videos, ...)
  src/components/admin/         <- AdminSidebar, DataTable, form, PageHeader, StatCard, StatusBadge (moved)
  src/components/ui/            <- copies of Button, Avatar, Sheet, Badge
  src/lib/mock/admin.ts         <- moved (admin pages are mock-data driven)
  src/lib/supabase/client.ts    <- copied
  src/lib/supabase/server.ts    <- copied
  src/utils/cn.ts               <- copied
  src/middleware.ts             <- NEW: every route admin-gated
```

### Admin app auth

- `/login` page: email/password + Google, Supabase sign-in (same action logic as main app's `signInWithPassword` / `signInWithGoogle`), success -> `/dashboard`.
- Middleware (applies to ALL admin app routes):
  1. No session -> redirect `/login?next=<pathname>`.
  2. Session present -> check `User.isAdmin` (from `user.app_metadata.isAdmin`, `user.user_metadata.role === "ADMIN"`, or DB query against `public.User` via service role). If not admin -> redirect to `https://getnayi.com`.
  3. Logged-in admin hitting `/login` -> redirect `/dashboard`.
- Same Supabase project (ref `haftbxkpnopgnprexgyw`); admin role flag lives in `public.User.isAdmin` / `role`.

### Main app changes

1. `git mv` admin pages and components into `apps/admin/` (they are only used by the admin panel).
2. `src/middleware.ts`:
   - Remove `/admin` from `PROTECTED_PATHS`.
   - Remove the admin role-check block entirely.
   - Add rewrite: `pathname.startsWith("/admin")` -> `https://admin.getnayi.com/<rest>` (preserving query string).
3. `/admin` 404s at the app level, but middleware intercepts before that (matcher already covers non-static paths).

### Shared UI duplication

Only 4 UI components are used by admin pages: `Button` (18 refs), `Avatar` (6), `Sheet` (6), `Badge` (3). Copy them into `apps/admin/src/components/ui/` with their current code. They must live inside `apps/admin` because Vercel builds the admin project with Root Directory = `apps/admin` (files outside are not part of the build).

`Button`/`Sheet` may pull in small transitive deps (`cn`, `clsx`, `tailwind-merge`, `class-variance-authority`, Radix dialog for Sheet) — copy those too. No shared-package plumbing.

### Admin pages are mock-driven

Admin pages import `@/lib/mock/admin` for data (confirmed: 15 refs; no direct Supabase table reads in admin pages). So the admin app needs `src/lib/mock/admin.ts` but NOT prisma, bunny, or the app's real API routes. Keep it that way; wiring real Supabase data into admin pages is out of scope for this separation.

### Path rewrite inside the admin app

Moved admin code references `/admin/...` paths that must become root paths in the new app:

- `src/components/admin/AdminSidebar.tsx`: 22 nav items with `href: "/admin/<section>"` → strip the `/admin` prefix so links become `/dashboard`, `/users`, etc.
- `src/app/admin/login/page.tsx`: `router.push("/admin/dashboard")` → `/dashboard`.
- Middleware redirect targets in the admin app (`/login?next=...`, admin-bounce to `https://getnayi.com`) are already root-relative by design.
- `src/app/(panel)/page.tsx` (redirect to `/admin/dashboard`) → `/dashboard`.

Search the moved tree for any remaining `"/admin` string literals and strip the prefix; there should be no `/admin` paths left inside `apps/admin`.

## Deploy

1. Vercel project #2 (e.g. `shristy-admin`) connected to the same GitHub repo.
2. Root Directory = `apps/admin` (build command: `npm run build` inside that dir).
3. Custom domain `admin.getnayi.com` added to project #2.
4. Env vars on BOTH projects: `NEXT_PUBLIC_SUPABASE_URL`, `NEXT_PUBLIC_SUPABASE_ANON_KEY`, `SUPABASE_SERVICE_ROLE_KEY`.
5. Main project unchanged.

## Verification

- `npx tsc --noEmit` and `npm run lint` clean in BOTH apps.
- `next build` succeeds for `apps/admin` (run from the temp `buildcheck` copy due to the OneDrive `.next` EINVAL blocker).
- Runtime: admin login -> dashboard renders; non-admin session -> bounced to getnayi.com; `/admin/x` on main app -> redirected to subdomain.
- Main app typecheck/lint still clean after removing admin routes.

## Out of scope

- Real (non-mock) data wiring for admin pages.
- Role management UI or admin provisioning.
- SSO / MFA for the admin app.
- Changing the main app's public routes or design.
