# Design: Separate Admin Panel onto admin.getnayi.com

**Date:** 2026-08-02
**Status:** Approved (rev 2 — added: remove ALL mock data, wire everything to real Supabase/Prisma data)
**Decision:** Split the admin panel out of the main app into a standalone Next.js app deployed to `admin.getnayi.com`, served as a second Vercel project from the same repo. In the same effort, delete every mock/demo data source from BOTH apps and wire every page that currently renders mock data to real database data.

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
  src/lib/supabase/admin.ts     <- copied (service-role server client for admin data reads)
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

## Mock data removal (rev 2)

Every mock/demo data source is deleted; every page that rendered mock data now renders real database data (or an empty state when the table has no rows). No `[]` placeholder arrays, no Unsplash demo catalogs, no hardcoded demo feed.

### Sources to delete

1. `src/lib/mock/admin.ts` — mock users, videos, reports, tickets, audit logs, api keys, feature flags, creators, brands, notifications, analytics series. Currently all arrays are `[]` (empty), so pages already show empty states.
2. `src/features/feed/feed-data.ts` — demo `categories`, `creators`, `brands`, `products`, `feed`, `comments`, `searchResults`, `trendingCreators`, `trendingBrands`, `trendingSearches` (Unsplash demo content). Consumers confirmed: `activity`, `brand/[id]`, `category/[id]`, `creator/[id]`, `discover`, `profile`, `profile/edit`, `profile/followers`, `profile/following`, `saved`, `search`, `search/results`, `trending`, `video/[id]`, `video/[id]/comments`, plus `CommentsSheet`, `FeedTabs`, `ReportSheet`, `ProductSheet`.
3. `src/features/feed/index.ts` — re-exports of the above (keep the file, prune exports).
4. `src/hooks/useFeed.ts` fallback + any other file importing the above.

### Real data replacement (main app)

Existing API routes that already serve real DB data — pages must consume these:

- `/api/feed` (status=PUBLISHED videos, category + following filters) → `useFeed` (already used by feed page) → discover, trending, category/[id], video/[id], saved, profile grids
- `/api/categories` (real Category rows + video counts) → search, discover, FeedTabs chips
- `/api/search?q=&type=` (videos/creators/brands/products) → search/results
- `/api/videos/[id]/comments` → CommentsSheet, video/[id]/comments
- `/api/me`, `/api/notifications` → profile, activity

New API routes needed (server-side Prisma/Supabase reads, same patterns as existing):

- `/api/trending` — top videos by likeCount, top creators, top brands (join ProductLink/creator counts); replaces `trendingCreators`/`trendingBrands`/`trendingSearches` (searches: derive top terms from a real signal or drop the section if none — no fake data)
- `/api/creators` + `/api/creators/[id]` — real CreatorProfile rows joined with User; replaces `creators`/`creatorById`/`videosByCreator`
- `/api/brands` + `/api/brands/[id]` — real BrandProfile rows; replaces `brands`/`brandById`/`videosByBrand`
- `/api/products` — real ProductLink rows; replaces `products`
- `/api/saved` — real Save rows for current user; replaces saved page `feed` filter
- `/api/profile/followers` + `/api/profile/following` — real Follow rows; replaces `creators` demo lists
- `/api/suggestions` (search suggestions) — real term list derived from DB (e.g. distinct category names + recent searches stored) — replaces `trendingSearches`

Where a table has no rows (e.g. `Comment` has 0 rows in prod), pages render the empty state already built into them — never fall back to fake data.

### Real data replacement (admin app)

Admin pages read directly from Supabase/Prisma using the service-role server client (server components, no per-page API routes needed — the admin app IS the admin surface):

- Users page → `public.User` (+ Follow/Like/Video counts)
- Videos page → `public.Video` (+ creator, category, ProductLink)
- Categories page → `public.Category` (+ video counts)
- Reports page → `public.Report` (+ reporter, video)
- Moderation page → `public.Video` where status != PUBLISHED
- Creators/Brands pages → `CreatorProfile`/`BrandProfile` (+ User join)
- Audit logs → `AuditLog`; Notifications → `Notification`; CMS → `CmsPage`
- Analytics/dashboard → aggregate queries (counts by day from Video.createdAt, top categories by video count)
- API keys, feature flags, backup, maintenance, storage, health, security, support tickets → tables don't exist in Phase 1; these pages show a proper "Not available in Phase 1" empty state with an icon + description (NOT fake rows, NOT deleted — the sections stay as planned product surface)

Admin `DataTable`/`form`/`PageHeader`/`StatusBadge`/`StatCard` components stay — only data sources change.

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
- grep proves zero remaining imports of `feed-data` / `lib/mock` in either app.

## Out of scope

- Role management UI or admin provisioning.
- SSO / MFA for the admin app.
- New DB tables for Phase-1-absent features (api keys, feature flags, tickets, backups) — those admin sections show a Phase 1 empty state instead.
- Changing the main app's public routes or design.

---

## Implementation status (2026-08-03)

**Phase 0 — Preflight: DONE** (env verified, seed data present, ports 3000/3001)
**Phase 1 — Scaffold `apps/admin`: DONE** (standalone buildable app skeleton)
**Phase 2 — Move admin code: DONE** (`git mv` of all 24 pages + admin components into `apps/admin`; `/admin` prefix stripped from all hrefs/paths; no `/admin` literals remain in `apps/admin`)
**Phase 3 — Admin auth: DONE** (real `/login` + Google, middleware gate with service-role fallback, `/auth/callback`, signOut)
**Phase 4 — Main-app middleware: DONE** (307 redirect `/admin*` → `NEXT_PUBLIC_ADMIN_URL` with query preserved; admin removed from PROTECTED_PATHS)
**Phase 5 — Main-app real-data wiring: DONE** (all consumers off mocks — feed, discover, trending, search, category/brand/creator pages, profile tabs, saved, video detail + comments, activity, upload)
**Phase 6 — Admin-app real-data wiring: DONE** (11 service-role API routes: counts, analytics, videos, categories, moderation, reports, users, creators, brands, notifications, me; 15 pages rewired; static shells for Phase-1-absent surfaces — api-keys, audit-logs, feature-flags, security, support)
**Phase 7 — Delete mock data: DONE** (`feed-data.ts`, `lib/mock/admin.ts` in both apps, stale re-exports pruned; `src/features/feed/index.ts` now exports components only)
**Phase 8 — Verification: DONE** (zero-mock greps both apps; typecheck + lint green both apps; builds pass in temp `buildcheck` copy; middleware redirects verified live on :3001; `supabase get_advisors` — no new advisories; `service_role` granted CRUD on all 15 tables via migration `grant_service_role_admin_tables`)
**Phase 8.5 — Authenticated smoke test (:3001, real admin session): DONE** (login → dashboard counts real; videos filters/search; users; reports/moderation empty states; categories counts; analytics; creators/brands; notifications send; profile; unauth guard → `/login`). **Bug found + fixed:** `Notification.id` (and `Report.id`) have no DB default → POST inserts 500'd; added `crypto.randomUUID()` in `apps/admin/src/app/api/notifications/route.ts` and `src/app/api/reports/route.ts`. Test broadcast cleaned up. Minor gaps noted: no sign-out control in admin UI (`signOutAdmin` action unwired); non-admin bounce not browser-tested (no non-admin credentials); favicon 404 (cosmetic).
**Phase 9 — Docs + deploy handoff: DONE for docs** (AGENTS.md updated; this status section added)

### Deploy handoff (user)
1. Vercel project #2 `getnayi-admin`: Root Directory `apps/admin`, framework Next.js.
2. Env vars both projects: `NEXT_PUBLIC_SUPABASE_URL`, `NEXT_PUBLIC_SUPABASE_ANON_KEY`, `SUPABASE_SERVICE_ROLE_KEY`; admin also `NEXT_PUBLIC_SITE_URL=https://admin.getnayi.com`, `NEXT_PUBLIC_MAIN_SITE_URL=https://getnayi.com`; main also `NEXT_PUBLIC_ADMIN_URL=https://admin.getnayi.com`.
3. Domain `admin.getnayi.com` → project #2.
4. Deploy both; verify `https://getnayi.com/admin/dashboard` → `https://admin.getnayi.com/dashboard` serves the admin UI.
