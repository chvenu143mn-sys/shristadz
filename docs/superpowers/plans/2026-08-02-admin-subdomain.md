# Implementation Plan: Admin Subdomain Split

| | |
|---|---|
| **Spec** | `docs/superpowers/specs/2026-08-02-admin-subdomain-design.md` (rev 2, approved) |
| **Goal** | Extract the admin panel into a standalone Next.js app at `apps/admin` (deployed to `admin.getnayi.com` as a separate Vercel project), remove `/admin*` from the main app, and delete ALL mock data — wire every page in both apps to real Supabase/Prisma data. |
| **Plan version** | 1.0 |
| **Implementation cost** | ~9 phases, 1–2 working sessions. Each phase ends in a buildable, committed state. |
| **Date** | 2026-08-03 |

---

## 1. Architecture

```
shristy repo (monorepo, one Vercel project per app)
│
├── / (main app — getnayi.com)                 Next.js 15, App Router
│   ├── src/app/(main)/*                        feed, search, profile, video, discover, trending…
│   ├── src/app/auth/*                          login/register/onboarding + callback
│   ├── src/app/api/*                           REST routes (Supabase + Prisma)
│   ├── src/features/feed/*                     feed components (NO data after Phase 7)
│   └── src/middleware.ts                       PROTECTED_PATHS; /admin* → redirect to ADMIN_URL
│
└── apps/admin (admin app — admin.getnayi.com)  NEW — self-sufficient copy
    ├── src/app/(panel)/*                        dashboard, videos, users, … (moved + /admin stripped)
    ├── src/app/login/page.tsx                  real Supabase sign-in + isAdmin gate
    ├── src/app/auth/callback/route.ts          OAuth code exchange
    ├── src/app/middleware.ts                   session + isAdmin gate
    ├── src/lib/supabase/*                      server / admin (service-role) / client
    └── src/components/{admin,ui}/*             AdminSidebar, DataTable, form, Button, Sheet, …
```

### Key decisions (rationale)

1. **Admin app is Prisma-free.** All admin reads/writes go through the Supabase service-role client. Avoids a second `prisma generate`, keeps the admin bundle small, and matches the "migrating to Supabase client" trajectory in AGENTS.md.
2. **Admin app has no `Providers`/Toast/store.** Verified by grep: zero admin files import `useToast`, `@/store`, or `@/providers`. Root layout is plain.
3. **Route shape in admin:** keep the `(panel)` route group so `git mv` of `src/app/admin/(panel)/**` lands unchanged except `href`s. `/` (i.e. `(panel)/page.tsx`) redirects to `/dashboard`. Login lives at `src/app/login/page.tsx` (outside the group).
4. **Main-app redirect target is configurable:** `NEXT_PUBLIC_ADMIN_URL` env (default `https://admin.getnayi.com`); dev sets it to `http://localhost:3001`. (Decision 2026-08-03: **redirect**, not rewrite — see §16.4.)
5. **Editorial constants survive mock deletion:** `reportReasons` and `trendingSearches` become curated inline constants in `src/lib/constants.ts` — they are product copy, not data.
6. **Phase-1 "Not available" admin pages** (no backing table): cms, backup, maintenance, health, storage, security, settings, api-keys, support, audit-logs → static shell with a clear message, never fake rows. `feature-flags` keeps its toggle UI but flags are a local-only array (not persisted).
7. **Real-data admin pages:** dashboard, analytics, videos, categories, moderation, reports, users, creators, brands, notifications (broadcast insert), profile (session + password change).
8. **Mocks are deleted LAST** (Phase 7). Until then the main app still compiles if wiring regresses — wiring is done page-by-page against real APIs first.

---

## 2. Build order

| # | Phase | Result |
|---|-------|--------|
| 0 | Preflight | env verified, seed data present, ports decided |
| 1 | Scaffold `apps/admin` | standalone buildable app skeleton |
| 2 | Move admin code | all admin pages/components live in `apps/admin`, `/admin` stripped |
| 3 | Admin auth | real login, middleware gate, callback, signOut |
| 4 | Main-app middleware | `/admin*` redirect, admin removed from PROTECTED_PATHS |
| 5 | Main-app real-data wiring | new + extended API routes; all 18 consumers off mocks |
| 6 | Admin-app real-data wiring | 11 real pages, 9 "Not available" shells |
| 7 | Delete mock data | `feed-data.ts`, `lib/mock/admin.ts`, stale re-exports gone |
| 8 | Verification | greps, typecheck, lint, temp-copy builds, dev smoke test |
| 9 | Docs + deploy handoff | AGENTS.md updated; user runs Vercel steps |

Each phase commits separately (repo convention).

---

## 3. File map

Legend: **A** add · **E** edit · **M** move (git mv) · **C** copy · **D** delete

### Scaffold — `apps/admin`
| Path | Op | Notes |
|---|---|---|
| `apps/admin/package.json` | A | deps: next, react, react-dom, @supabase/ssr, @supabase/supabase-js, lucide-react, class-variance-authority, clsx, tailwind-merge, @radix-ui/react-dialog. dev: typescript, @types/*, tailwindcss, @tailwindcss/postcss, postcss, eslint, eslint-config-next |
| `apps/admin/tsconfig.json` | A | copy root, drop `my-project`/`startup-docs` excludes |
| `apps/admin/next.config.mjs` | A | `outputFileTracingRoot: __dirname`, `images.unoptimized: true` |
| `apps/admin/postcss.config.js` | A | `@tailwindcss/postcss` |
| `apps/admin/.eslintrc.json` | A | `{ "extends": ["next/core-web-vitals"] }` |
| `apps/admin/.gitignore` | A | node_modules, .next, .env*.local, *.log |
| `apps/admin/.env.example` | A | documented env vars (below) |
| `apps/admin/src/app/globals.css` | C | from root; `@config "../../tailwind.config.ts"` resolves to `apps/admin/tailwind.config.ts` (verified) |
| `apps/admin/src/app/layout.tsx` | A | admin metadata; **no Providers** |
| `apps/admin/tailwind.config.ts` | C | root config; imports `./src/design-system` (copied below) |
| `apps/admin/src/design-system/*` | C | 5 files (colors, index, spacing, theme, typography) |
| `apps/admin/src/lib/utils.ts` | C | cn = clsx + tailwind-merge (Sheet + layout deps) |
| `apps/admin/src/utils/cn.ts` | C | plain cn (Button, Avatar, Badge, admin components) |
| `apps/admin/src/lib/supabase/{server,admin,client}.ts` | C | from root |
| `apps/admin/src/lib/session.ts` | C | trimmed: getCurrentUser, requireAuth, requireAdmin (no backfill) |
| `apps/admin/src/lib/constants.ts` | A | shared admin copy (e.g. status labels) |

### Phase 2 — moved admin code (prefixes stripped)
| Path (from → to) | Op |
|---|---|
| `src/app/admin/(panel)/**` → `apps/admin/src/app/(panel)/**` | M |
| `src/app/admin/login/page.tsx` → `apps/admin/src/app/login/page.tsx` | M |
| `src/components/admin/{AdminSidebar,DataTable,form,PageHeader,StatCard,StatusBadge}.tsx` → `apps/admin/src/components/admin/` | M |
| `src/components/ui/{Button,Avatar,Badge,Sheet}.tsx` → `apps/admin/src/components/ui/` | C |
| `src/app/admin/(panel)/layout.tsx` | M (unchanged body) |

### Phase 3–4 — auth
| Path | Op |
|---|---|
| `apps/admin/src/app/auth/callback/route.ts` | A (copy root callback; default next `/dashboard`) |
| `apps/admin/src/middleware.ts` | A |
| `apps/admin/src/lib/supabase/actions.ts` | A (signInAsAdmin, signOutAdmin) |
| `apps/admin/src/app/login/page.tsx` | E (real auth, useActionState) |
| `src/middleware.ts` | E (admin redirect; PROTECTED_PATHS shrink) |

### Phase 5 — main-app API routes
| Path | Op |
|---|---|
| `src/app/api/trending/route.ts` | A |
| `src/app/api/creators/route.ts` | A |
| `src/app/api/creators/[id]/route.ts` | A |
| `src/app/api/brands/route.ts` | A |
| `src/app/api/brands/[id]/route.ts` | A |
| `src/app/api/products/route.ts` | A |
| `src/app/api/saved/route.ts` | A |
| `src/app/api/reports/route.ts` | A (POST) |
| `src/app/api/suggestions/route.ts` | A |
| `src/app/api/users/[id]/followers/route.ts` | A |
| `src/app/api/users/[id]/following/route.ts` | A |
| `src/app/api/users/[id]/liked/route.ts` | A |
| `src/app/api/videos/[id]/route.ts` | A |
| `src/app/api/feed/route.ts` | E (optional `creatorId` param) |
| `src/app/api/search/route.ts` | E (grouped `type` result) |
| `src/app/api/me/route.ts` | E (PATCH update) |

### Phase 5 — main-app pages (see §7 for per-page wiring)
| Path | Op |
|---|---|
| `src/hooks/useFeed.ts` | E (transform: real followers/rating) |
| `src/lib/constants.ts` | A (reportReasons, trendingSearches) |
| `src/app/(main)/discover/page.tsx` | E |
| `src/app/(main)/trending/page.tsx` | E |
| `src/app/(main)/search/page.tsx` | E |
| `src/app/(main)/search/results/page.tsx` | E |
| `src/app/(main)/saved/page.tsx` | E |
| `src/app/(main)/activity/page.tsx` | E |
| `src/app/(main)/profile/page.tsx` | E |
| `src/app/(main)/profile/edit/page.tsx` | E |
| `src/app/(main)/profile/followers/page.tsx` | E |
| `src/app/(main)/profile/following/page.tsx` | E |
| `src/app/(main)/video/[id]/page.tsx` | E |
| `src/app/(main)/video/[id]/comments/page.tsx` | E |
| `src/app/(main)/category/[id]/page.tsx` | E |
| `src/app/(main)/brand/[id]/page.tsx` | E |
| `src/app/(main)/creator/[id]/page.tsx` | E |
| `src/features/feed/components/FeedTabs.tsx` | E |
| `src/features/feed/components/CommentsSheet.tsx` | E |
| `src/features/feed/components/ReportSheet.tsx` | E |
| `src/features/feed/components/ProductSheet.tsx` | E (verify no data import) |

### Phase 7 — delete
| Path | Op |
|---|---|
| `src/features/feed/feed-data.ts` | D |
| `src/lib/mock/admin.ts` + `src/lib/mock/` | D |
| `src/features/feed/index.ts` | E (components only) |

---

## 4. Phase 0 — Preflight

- [ ] Verify `npm run db:seed` has run (feed needs real Video rows). If the DB is empty, run it; if the seed script is mock-derived, extend it with a handful of published videos across categories FIRST (before Phase 5 smoke tests).
- [ ] Confirm admin account `cvenu222@gmail.com` (`id 3e0d98a9-f7e0-4356-a421-6f6b51b922a9`) has `isAdmin = true` and role `ADMIN` in `public.User` (set via SQL if not).
- [ ] Add `NEXT_PUBLIC_ADMIN_URL=http://localhost:3001` to root `.env.local` for dev.
- [ ] Admin dev port: **3001** (`apps/admin/package.json` → `"dev": "next dev -p 3001"`).

---

## 5. Phase 1 — Scaffold `apps/admin`

Create the directory skeleton and every file below. Full contents for new files (copies are verbatim).

### `apps/admin/package.json`
```json
{
  "name": "getnayi-admin",
  "version": "0.1.0",
  "private": true,
  "scripts": {
    "dev": "next dev -p 3001",
    "build": "next build",
    "start": "next start -p 3001",
    "lint": "next lint",
    "typecheck": "tsc --noEmit"
  },
  "dependencies": {
    "@radix-ui/react-dialog": "^1.1.23",
    "@supabase/ssr": "^0.12.3",
    "@supabase/supabase-js": "^2.110.8",
    "class-variance-authority": "^0.7.1",
    "clsx": "^2.1.1",
    "lucide-react": "^0.451.0",
    "next": "^15.5.22",
    "react": "^19.2.8",
    "react-dom": "^19.2.8",
    "tailwind-merge": "^3.6.0"
  },
  "devDependencies": {
    "@tailwindcss/postcss": "^4.3.3",
    "@types/node": "^20.16.0",
    "@types/react": "^19.2.17",
    "@types/react-dom": "^19.2.3",
    "eslint": "^8.57.0",
    "eslint-config-next": "^15.5.22",
    "postcss": "^8.5.18",
    "tailwindcss": "^4.3.3",
    "typescript": "^5.5.4"
  },
  "overrides": {
    "sharp": ">=0.35.0",
    "postcss": "^8.5.18"
  }
}
```

### `apps/admin/tsconfig.json`
Copy root tsconfig verbatim; remove `"my-project"` and `"startup-docs"` from `exclude`.

### `apps/admin/next.config.mjs`
```js
/** @type {import('next').NextConfig} */
const nextConfig = {
  outputFileTracingRoot: __dirname,
  images: { unoptimized: true },
};
module.exports = nextConfig;
```

### `apps/admin/postcss.config.js`
```js
module.exports = { plugins: { "@tailwindcss/postcss": {} } };
```

### `apps/admin/.eslintrc.json`
```json
{ "extends": ["next/core-web-vitals"] }
```

### `apps/admin/.gitignore`
```
node_modules
.next
.env
.env.local
*.log
.DS_Store
```

### `apps/admin/.env.example`
```
NEXT_PUBLIC_SUPABASE_URL=
NEXT_PUBLIC_SUPABASE_ANON_KEY=
SUPABASE_SERVICE_ROLE_KEY=
# Where this admin app lives (used by auth callback redirect)
NEXT_PUBLIC_SITE_URL=http://localhost:3001
# Main app origin — non-admins are bounced here
NEXT_PUBLIC_MAIN_SITE_URL=https://getnayi.com
```

### `apps/admin/src/app/layout.tsx`
```tsx
import type { Metadata, Viewport } from "next";
import "./globals.css";

export const metadata: Metadata = {
  title: "Getnayi Admin",
  description: "Getnayi admin panel — content, moderation, analytics.",
};

export const viewport: Viewport = { themeColor: "#000000", width: "device-width", initialScale: 1 };

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en" className="dark">
      <body className="bg-bg text-ink min-h-[100dvh] font-sans antialiased">{children}</body>
    </html>
  );
}
```

### Copies (verbatim from root)
- `src/app/globals.css` → `apps/admin/src/app/globals.css`
- `tailwind.config.ts` → `apps/admin/tailwind.config.ts` (imports `./src/design-system` — copy that dir too)
- `src/design-system/{index,colors,spacing,theme,typography}.ts` → `apps/admin/src/design-system/`
- `src/lib/utils.ts` → `apps/admin/src/lib/utils.ts`
- `src/utils/cn.ts` → `apps/admin/src/utils/cn.ts`
- `src/lib/supabase/{server,admin,client}.ts` → `apps/admin/src/lib/supabase/`
  - **SECURITY (review fix):** add `import "server-only"` as the first line of `apps/admin/src/lib/supabase/admin.ts`. Without it, a `"use client"` page that imports `createAdminClient()` silently bundles `SUPABASE_SERVICE_ROLE_KEY` into client JS (visible in `_next/static`). `server-only` turns that mistake into a build error. Verify after Phase 6 with a grep that no `"use client"` file imports `@/lib/supabase/admin`.

### `apps/admin/src/lib/session.ts` (trimmed — no profile backfill)
```ts
import { createClient } from "@/lib/supabase/server";

export type CurrentUser = {
  id: string;
  email: string;
  name: string | null;
  username: string;
  image: string | null;
  role: string;
  isAdmin: boolean;
  isVerified: boolean;
};

export async function getCurrentUser(): Promise<CurrentUser | null> {
  try {
    const supabase = await createClient();
    const { data: { user: authUser }, error: authErr } = await supabase.auth.getUser();
    if (authErr || !authUser?.email) return null;
    const { data, error } = await supabase
      .from("User")
      .select("id, email, username, name, image, role, isAdmin, isVerified")
      .eq("id", authUser.id)
      .maybeSingle();
    if (error) throw error;
    return (data as CurrentUser) ?? null;
  } catch (err) {
    console.error("[getCurrentUser]", err);
    throw err;
  }
}

export async function requireAuth(): Promise<CurrentUser> {
  const user = await getCurrentUser();
  if (!user) throw new Error("Unauthorized");
  return user;
}

export async function requireAdmin(): Promise<CurrentUser> {
  const user = await requireAuth();
  if (!user.isAdmin && user.role !== "ADMIN") throw new Error("Forbidden");
  return user;
}
```

**Verify:** `npm install` inside `apps/admin`, then run `apps/admin` dev on 3001 and confirm the shell renders (temp `src/app/(panel)/dashboard/page.tsx` placeholder or the moved pages from Phase 2 — order below does move first, so this step just confirms install + tailwind compile).

---

## 6. Phase 2 — Move admin code into `apps/admin`

```powershell
# from repo root
git mv "src/app/admin/(panel)" "apps/admin/src/app/(panel)"
git mv "src/app/admin/login" "apps/admin/src/app/login"
git mv "src/components/admin" "apps/admin/src/components/admin"
Copy-Item "src/components/ui/Button.tsx", "src/components/ui/Avatar.tsx", "src/components/ui/Badge.tsx", "src/components/ui/Sheet.tsx" "apps/admin/src/components/ui/"
```
(Then `git add apps/admin/src/components/ui/` for the copies.)

### Prefix strip — replace `/admin/` → `/` in these exact spots
1. `apps/admin/src/components/admin/AdminSidebar.tsx` — all 22 `href: "/admin/..."` in `navGroups` → `"/..."`.
2. `apps/admin/src/app/login/page.tsx` — `router.push("/admin/dashboard")` → `"/dashboard"` (this file is rewritten in Phase 3 anyway).
3. `apps/admin/src/app/(panel)/settings/page.tsx` — `<Link href="/admin/maintenance">` → `"/maintenance"`.
4. `apps/admin/src/app/(panel)/page.tsx` — `redirect("/admin/dashboard")` → `redirect("/dashboard")`.

No route files contain `/admin` in their own path segment (paths derive from the filesystem), so a repo-wide grep for `"/admin` inside `apps/admin` must come back empty except the above — verify with:
```powershell
Get-ChildItem -Recurse apps\admin -Include *.tsx,*.ts | Select-String -SimpleMatch '"/admin' | ForEach-Object { "$($_.Path):$($_.LineNumber)" }
```

### Import path check
Every moved file keeps `@/...` imports — the admin tsconfig maps `@/*` → `apps/admin/src/*`, so `@/components/admin/...`, `@/lib/supabase/admin` etc. resolve inside the new app. Sheet.tsx imports `@/lib/utils` (copied) and radix dialog (in deps). **Do not copy** `@/store`, `@/providers`, `@/hooks`, `@/types`, `@/utils/format`, `@/lib/prisma`, or `@/lib/mock` — admin must not reference them. Grep after move:
```powershell
Get-ChildItem -Recurse apps\admin -Include *.tsx,*.ts | Select-String -Pattern 'lib/mock|@/store|@/providers|@/hooks|@/types|@/lib/prisma|@/utils/format' | ForEach-Object { "$($_.Path):$($_.LineNumber):$($_.Line)" }
```
Phase 6 removes the remaining `@/lib/mock/admin` imports (expect ~13 files).

**Verify:** `npm run typecheck` + `npm run lint` in `apps/admin`; dev on 3001 renders sidebar + pages (mock data still present inside admin).

---

## 7. Phase 3 — Admin auth (real)

### `apps/admin/src/lib/supabase/actions.ts`
```ts
"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { createClient } from "@/lib/supabase/server";

export type AdminAuthResult = { error?: string };

export async function signInAsAdmin(
  _prev: AdminAuthResult,
  formData: FormData
): Promise<AdminAuthResult> {
  const email = String(formData.get("email") ?? "").trim();
  const password = String(formData.get("password") ?? "");
  if (!email || !password) return { error: "Enter your email and password." };

  const supabase = await createClient();
  const { error } = await supabase.auth.signInWithPassword({ email, password });
  if (error) return { error: "Invalid email or password." };

  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (user?.id) {
    // ADMIN REVIEW FIX (fail-closed): service-role check, not anon — RLS may block anon
    // reads of public.User, which would make `profile` null and let a non-admin through.
    const adminClient = createAdminClient();
    const { data: profile, error: profileErr } = await adminClient
      .from("User")
      .select("isAdmin, role")
      .eq("id", user.id)
      .maybeSingle();
    if (profileErr || !profile || (!profile.isAdmin && profile.role !== "ADMIN")) {
      await supabase.auth.signOut();
      return { error: "This account does not have admin access." };
    }
  }

  revalidatePath("/", "layout");
  redirect("/dashboard");
}

export async function signOutAdmin() {
  const supabase = await createClient();
  await supabase.auth.signOut();
  revalidatePath("/", "layout");
  redirect("/login");
}
```

### `apps/admin/src/app/login/page.tsx` (rewrite existing moved file)
Client page using `useActionState(signInAsAdmin, {})`; keep the existing card layout, `Field`/`inputClass`/`Button`. Submit the form with the action; `state.error` renders in the existing `<p className="text-micro font-medium text-like">`. Remove the fake `onSubmit` validation/`router.push`.

```tsx
"use client";

import { useActionState } from "react";
import { Button } from "@/components/ui/Button";
import { Field, inputClass } from "@/components/admin/form";
import { signInAsAdmin, type AdminAuthResult } from "@/lib/supabase/actions";

export default function AdminLoginPage() {
  const [state, formAction, pending] = useActionState<AdminAuthResult, FormData>(signInAsAdmin, {});

  return (
    <div className="flex min-h-screen items-center justify-center bg-bg px-4">
      <div className="w-full max-w-sm rounded-rlg border border-line bg-surface p-8">
        {/* header unchanged: G mark, "Admin sign in", "Admin access only" */}
        <form action={formAction} className="flex flex-col gap-4" noValidate>
          <Field label="Email">
            <input type="email" name="email" placeholder="admin@getnayi.com" className={inputClass} autoComplete="email" required />
          </Field>
          <Field label="Password">
            <input type="password" name="password" className={inputClass} autoComplete="current-password" required />
          </Field>
          {state.error && <p className="text-micro font-medium text-like">{state.error}</p>}
          <Button type="submit" fullWidth disabled={pending}>
            {pending ? "Signing in…" : "Sign in"}
          </Button>
        </form>
        <p className="pt-5 text-center text-micro text-ink-3">
          This area is restricted to Getnayi staff. All actions are logged.
        </p>
      </div>
    </div>
  );
}
```

### `apps/admin/src/middleware.ts`
Standard `@supabase/ssr` middleware (cookie handling on request/response), with the isAdmin check. Do **not** use `cookies()` from `next/headers` (not available in middleware). The DB check uses a **service-role** client (not anon) so RLS cannot block it — same pattern as the main app's `src/middleware.ts`.

```ts
import { createServerClient, type CookieOptions } from "@supabase/ssr";
import { NextResponse, type NextRequest } from "next/server";

const PUBLIC_PATHS = ["/login", "/auth/callback"];

export async function middleware(request: NextRequest) {
  const { pathname, origin } = request.nextUrl;

  if (pathname === "/") {
    return NextResponse.redirect(new URL("/dashboard", origin));
  }
  if (PUBLIC_PATHS.some((p) => pathname.startsWith(p))) {
    return NextResponse.next();
  }

  let response = NextResponse.next({ request });
  const supabase = createServerClient(
    process.env.NEXT_PUBLIC_SUPABASE_URL!,
    process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY!,
    {
      cookies: {
        getAll() {
          return request.cookies.getAll();
        },
        setAll(cookiesToSet) {
          cookiesToSet.forEach(({ name, value }) => request.cookies.set(name, value));
          response = NextResponse.next({ request });
          cookiesToSet.forEach(({ name, value, options }) =>
            response.cookies.set(name, value, options)
          );
        },
      },
    }
  );

  const {
    data: { user },
  } = await supabase.auth.getUser();

  if (!user) {
    return NextResponse.redirect(new URL("/login", origin));
  }

  const role = user.user_metadata?.role;
  const isAdminClaim = user.app_metadata?.isAdmin === true || role === "ADMIN";
  if (!isAdminClaim) {
    const adminClient = createServerClient(
      process.env.NEXT_PUBLIC_SUPABASE_URL!,
      process.env.SUPABASE_SERVICE_ROLE_KEY!,
      {
        cookies: {
          getAll() {
            return request.cookies.getAll();
          },
          setAll() {},
        },
      }
    );
    const { data: dbUser } = await adminClient
      .from("User")
      .select("isAdmin, role")
      .eq("id", user.id)
      .single();
    if (!dbUser || (!dbUser.isAdmin && dbUser.role !== "ADMIN")) {
      const mainSite = process.env.NEXT_PUBLIC_MAIN_SITE_URL ?? "https://getnayi.com";
      return NextResponse.redirect(`${mainSite}?from=admin`);
    }
  }

  return response;
}

export const config = {
  matcher: ["/((?!_next/static|_next/image|favicon.ico|.*\\.(?:svg|png|jpg|jpeg|gif|webp)$).*)"],
};
```

### `apps/admin/src/app/auth/callback/route.ts`
Copy the root app's callback; change default `next` to `"/dashboard"`. Required for any future Google-OAuth admin sign-in; harmless for password flow.

### `apps/admin/src/app/(panel)/layout.tsx`
Unchanged (header search + "Super Admin" badge + Avatar). The badge can later read the session; Phase 1 keeps it static.

**Verify:** `npm run typecheck` in `apps/admin`; dev 3001: `/login` real sign-in with admin account lands on `/dashboard`; a non-admin account is bounced; anonymous hits on `/dashboard` redirect to `/login`; `/` redirects to `/dashboard`.

---

## 8. Phase 4 — Main-app middleware

`src/middleware.ts` (current structure preserved):

```ts
const PROTECTED_PATHS = ["/upload", "/settings", "/saved", "/profile/edit"]; // /admin removed
// ADMIN_PUBLIC removed entirely

export async function middleware(request: NextRequest) {
  const { pathname } = request.nextUrl;

  if (pathname === "/admin" || pathname.startsWith("/admin/")) {
    const adminUrl = process.env.NEXT_PUBLIC_ADMIN_URL ?? "https://admin.getnayi.com";
    const url = new URL(pathname, adminUrl);
    url.search = request.nextUrl.search;
    return NextResponse.redirect(url);
  }

  // …existing cookie + session logic unchanged, using the trimmed PROTECTED_PATHS…
}
```

Notes:
- **Redirect (user decision 2026-08-03, option A), not rewrite.** Rationale: an external rewrite would mint `admin.getnayi.com/admin/dashboard` while the admin app strips `/admin` (404), and every client-side link/redirect in the admin app is root-relative (`/dashboard`) so in-app navigation would resolve against getnayi.com (404). Spec prose (L15/L145) says "redirect." A redirect is a 307 by default; the URL bar moves to `admin.getnayi.com/...` — this is the intended UX for old bookmarks/links.
- The redirect runs BEFORE any auth logic — `/admin*` never touches main-app auth.
- Preserve the query string explicitly (`url.search = request.nextUrl.search`).
- Use `NextResponse.redirect(url)` (default 307, keeps method semantics) — not 301, so browsers never cache the mapping in a way that blocks rollback.
- Dev: with `NEXT_PUBLIC_ADMIN_URL=http://localhost:3001`, `/admin` on :3000 redirects to the admin app.
- Keep the existing `config.matcher` (ensure it includes `/admin` paths).

**Verify:** dev: `/admin/dashboard` on :3000 redirects to `http://localhost:3001/dashboard` and the admin app renders; `src/app/admin` no longer exists, so a plain request to `/admin` with the redirect disabled would 404 — confirm the redirect masks this; query params (`?from=foo`) survive the redirect.

---

## 9. Phase 5 — Main-app real-data wiring

### 9.1 New/extended API routes

All route files follow the `/api/feed` conventions (server component, `createClient()` from `@/lib/supabase/server`, `NextResponse.json`, Supabase query builder, `requireAuth` where needed).

> **Next 15 rule (review fix):** every new dynamic route handler must use the awaited-Promise signature, matching the existing `src/app/api/users/[id]/route.ts`:
> ```ts
> export async function GET(request: NextRequest, { params }: { params: Promise<{ id: string }> }) {
>   const { id } = await params;
>   ...
> }
> ```
> The snippets below write `params.id` synchronously — **replace each with `const { id } = await params;`** in `creators/[id]`, `users/[id]/followers`, `users/[id]/following`, `users/[id]/liked`, `videos/[id]` (new GET), and any others. `request: NextRequest` type import too (not plain `Request`).

#### `src/app/api/trending/route.ts` (GET)
```ts
import { NextResponse } from "next/server";
import { createClient } from "@/lib/supabase/server";

const VIDEO_SELECT = `id, description, thumbnailUrl, videoUrl, createdAt,
  likeCount, commentCount, shareCount, saveCount,
  category:Category(slug, name),
  creator:User!Video_creatorId_fkey(id, username, name, image, isVerified,
    followerCount, creatorProfile:CreatorProfile(displayName, tagline, socialLinks)),
  products:ProductLink(id, title, url, price, imageUrl, isAffiliate)`;

export async function GET() {
  const supabase = await createClient();
  const { data: videos, error } = await supabase
    .from("Video")
    .select(VIDEO_SELECT)
    .eq("status", "PUBLISHED")
    .order("likeCount", { ascending: false })
    .limit(30);
  if (error) return NextResponse.json({ error: error.message }, { status: 500 });

  const seen = new Set<string>();
  const products = (videos ?? [])
    .flatMap((v) => v.products ?? [])
    .filter((p) => (seen.has(p.id) ? false : (seen.add(p.id), true)));

  // REVIEW FIX (spec §API): /api/trending must return topCreators + topBrands too
  const [creatorsRes, brandsRes] = await Promise.all([
    supabase
      .from("User")
      .select(`id, username, name, image, isVerified, followerCount, videoCount,
        creatorProfile:CreatorProfile(displayName, tagline, categoryId)`)
      .eq("role", "CREATOR")
      .order("followerCount", { ascending: false })
      .limit(8),
    supabase
      .from("User")
      .select(`id, username, name, image, isVerified, followerCount, videoCount,
        brandProfile:BrandProfile(brandName, categoryId)`)
      .neq("brandProfile", null)
      .order("followerCount", { ascending: false })
      .limit(8),
  ]);
  if (creatorsRes.error) return NextResponse.json({ error: creatorsRes.error.message }, { status: 500 });
  if (brandsRes.error) return NextResponse.json({ error: brandsRes.error.message }, { status: 500 });

  return NextResponse.json({
    videos: videos ?? [],
    products,
    topCreators: creatorsRes.data ?? [],
    topBrands: brandsRes.data ?? [],
  });
}
```

#### `src/app/api/creators/route.ts` (GET, optional `q`)
```ts
export async function GET(request: Request) {
  const { searchParams } = new URL(request.url);
  const q = (searchParams.get("q") ?? "").trim();
  const supabase = await createClient();
  let query = supabase
    .from("User")
    .select(`id, username, name, image, isVerified, followerCount, videoCount,
      creatorProfile:CreatorProfile(displayName, tagline, categoryId)`)
    .eq("role", "CREATOR")
    .order("followerCount", { ascending: false })
    .limit(50);
  if (q) query = query.or(`username.ilike.%${q}%,name.ilike.%${q}%,creatorProfile.displayName.ilike.%${q}%`);
  const { data, error } = await query;
  if (error) return NextResponse.json({ error: error.message }, { status: 500 });
  return NextResponse.json({ creators: data ?? [] });
}
```

#### `src/app/api/creators/[id]/route.ts` (GET)
Video select same as trending (reuse constant in file or `src/lib/feed-select.ts`). Flow:
```ts
// creator row
const { data: creator, error } = await supabase
  .from("User")
  .select(`id, username, name, image, bio, isVerified, followerCount, followingCount, videoCount, createdAt,
    creatorProfile:CreatorProfile(displayName, tagline, categoryId, socialLinks)`)
  .eq("id", params.id)
  .maybeSingle();
if (error || !creator) return NextResponse.json({ error: "Not found" }, { status: 404 });
// published videos
const { data: videos } = await supabase
  .from("Video")
  .select(VIDEO_SELECT)
  .eq("creatorId", params.id)
  .eq("status", "PUBLISHED")
  .order("createdAt", { ascending: false })
  .limit(50);
return NextResponse.json({ creator, videos: videos ?? [] });
```
> Verify FK names on `Video` (`creator:User!Video_creatorId_fkey`) and `Follow` before writing — mirror the existing `/api/feed` hints (already confirmed there).

#### `src/app/api/brands/route.ts` (GET)
```ts
const { data, error } = await supabase
  .from("User")
  .select(`id, username, name, image, isVerified, followerCount, videoCount,
    brandProfile:BrandProfile(brandName, description, logo, website, categoryId)`)
  .not("brandProfile", "is", null)
  .order("followerCount", { ascending: false })
  .limit(50);
```

#### `src/app/api/brands/[id]/route.ts` (GET)
Brand row + videos (same select, `creatorId = params.id`) + flattened product list (like trending).

#### `src/app/api/products/route.ts` (GET, optional `q`)
```ts
let query = supabase
  .from("ProductLink")
  .select(`id, title, url, price, imageUrl, isAffiliate,
    video:Video(creator:User!Video_creatorId_fkey(id, username, name, image, creatorProfile:CreatorProfile(displayName)))`)
  .order("createdAt", { ascending: false })
  .limit(50);
if (q) query = query.ilike("title", `%${q}%`);
```

#### `src/app/api/saved/route.ts` (GET — auth)
```ts
const user = await requireAuth();
const { data, error } = await supabase
  .from("Save")
  .select(`createdAt, video:Video(${VIDEO_SELECT.replace(/creator:User!Video_creatorId_fkey/g, "creator:User!Video_creatorId_fkey")})`)
  .eq("userId", user.id)
  .order("createdAt", { ascending: false })
  .limit(50);
return NextResponse.json({ videos: (data ?? []).map((s) => s.video) });
```
Wrap `requireAuth` in try/catch → `401` on failure (mirror `/api/me`).

#### `src/app/api/reports/route.ts` (POST — auth)
```ts
export async function POST(request: Request) {
  const user = await requireAuth();
  const body = await request.json().catch(() => null);
  const { videoId, reason, description } = body ?? {};
  if (!videoId || !reason) return NextResponse.json({ error: "videoId and reason are required" }, { status: 400 });
  const { error } = await supabase.from("Report").insert({ videoId, reporterId: user.id, reason, description: description ?? null });
  if (error) return NextResponse.json({ error: error.message }, { status: 500 });
  return NextResponse.json({ ok: true });
}
```
> Verify `Report` column names in Prisma schema (`reporterId`, `reason`, `description`, `status`) before writing; adjust if different.

#### `src/app/api/suggestions/route.ts` (GET — auth optional)
Creators to follow: `role = CREATOR`, exclude ids already followed by the current user (when authed), order by `followerCount desc`, limit 12.

#### `src/app/api/users/[id]/followers/route.ts` + `following/route.ts` (GET)
```ts
// followers of user [id]:
const { data, error } = await supabase
  .from("Follow")
  .select(`createdAt, follower:User!Follow_followerId_fkey(id, username, name, image, isVerified, followerCount)`)
  .eq("followingId", params.id)
  .order("createdAt", { ascending: false })
  .limit(50);
return NextResponse.json({ users: (data ?? []).map((f) => f.follower) });

// following of user [id]: same but .select("..., following:User!Follow_followingId_fkey(...)").eq("followerId", params.id)
```
> Verify FK names via `supabase list_tables verbose` or `\d "Follow"` before writing.

#### `src/app/api/users/[id]/liked/route.ts` (GET)
`Like` join `Video` (same select), `.eq("userId", params.id)`, ordered desc, map to `videos`.

#### `src/app/api/videos/[id]/route.ts` (GET)
Video by id (VIDEO_SELECT), `.eq("status", "PUBLISHED").maybeSingle()` → 404 if absent. Return `{ video }`.

#### `src/app/api/feed/route.ts` (E)
Add one optional param before the existing query building:
```ts
const creatorId = searchParams.get("creatorId");
…
if (creatorId) query = query.eq("creatorId", creatorId);
```

#### `src/app/api/search/route.ts` (E)
Keep Prisma. Accept `type` in `all | videos | creators | brands | products` (default `all`) and return grouped results:
```ts
// existing creators query stays
// add:
const videos = await prisma.video.findMany({
  where: { status: "PUBLISHED", OR: [{ description: { contains: q, mode: "insensitive" } }, { title: { contains: q, mode: "insensitive" } }] },
  include: { creator: { include: { creatorProfile: true } }, category: true, products: true, _count: { select: { likes: true, comments: true, saves: true } } },
  orderBy: { createdAt: "desc" },
  take: 20,
});
const brands = await prisma.user.findMany({ where: { brandProfile: { isNot: null }, OR: [username/name contains] }, include: { brandProfile: true }, take: 20 });
const products = await prisma.productLink.findMany({ where: { title: { contains: q, mode: "insensitive" } }, include: { video: { include: { creator: true } } }, take: 20 });
```
Keep response shape `{ videos, creators, brands, products }` with `type` filtering done client-side or via `take`/empty arrays per type.

#### `src/app/api/me/route.ts` (E — add PATCH)
```ts
export async function PATCH(request: Request) {
  const user = await requireAuth();
  const body = await request.json().catch(() => null);
  const { name, bio, image, username } = body ?? {};
  const patch: Record<string, unknown> = {};
  if (typeof name === "string") patch.name = name.slice(0, 60);
  if (typeof bio === "string") patch.bio = bio.slice(0, 150);
  if (typeof image === "string") patch.image = image;
  if (typeof username === "string" && /^[a-z0-9_]{3,20}$/.test(username)) patch.username = username;
  if (Object.keys(patch).length === 0) return NextResponse.json({ error: "Nothing to update" }, { status: 400 });
  const { data, error } = await supabase.from("User").update(patch).eq("id", user.id).select().single();
  if (error) return NextResponse.json({ error: error.message }, { status: 500 });
  return NextResponse.json({ user: data });
}
```

### 9.2 `src/hooks/useFeed.ts` transform fixes
- `followers`: `formatFollowers(creator.followerCount ?? 0)` — compact: `<1000` → raw, `<1M` → `(n/1000).toFixed(1)+"k"`, else `(n/1e6).toFixed(1)+"m"`.
- `following`: `"0"` → `formatFollowers(creator.followingCount ?? 0)`.
- `rating`: `product.rating ?? 4.5` (keep fallback; ProductLink has no rating column).
- `reviewCount`: keep `0`.
- `tags`: keep `[]`.
- Everything else (price parse, avatar fallback, brand name) stays.

### 9.3 `src/lib/constants.ts` (A)
```ts
export const reportReasons = [
  { id: "spam", label: "Spam or misleading" },
  { id: "scam", label: "Scam or fraud" },
  { id: "inappropriate", label: "Inappropriate content" },
  { id: "copyright", label: "Copyright violation" },
  { id: "other", label: "Other" },
];

export const trendingSearches = [
  "linen shirt", "minimal backpack", "phone stand", "edc knife", "desk lamp", "sneakers",
];
```
> Match the exact `reportReasons` shape currently used by `ReportSheet` (id + label keys — verify against the file before finalizing).

### 9.4 Page-by-page wiring (each page: fetch real data, keep UI/UX identical)

| Page | Replace | With |
|---|---|---|
| `(main)/discover` | `feed, trendingCreators, trendingBrands, trendingSearches, categories, products` | On mount: `/api/trending` → `{videos, products, topCreators, topBrands}` (creators/brands no longer derived — use `topCreators`/`topBrands` directly); `/api/categories` for pills; `trendingSearches` from `@/lib/constants`; local search filters + `recent` array stay; follow button → `POST /api/users/[id]/follow` (existing route) with toast; `openVideo` → `/feed?v=` unchanged |
| `(main)/trending` | `feed`, `trending*`, `products` | `/api/trending` → `{videos, products, topCreators, topBrands}` (server already sorts by likes; drop client-side sort or keep as no-op re-sort) |
| `(main)/search` | `categories`, `trendingSearches` | `/api/categories`; constants for trendingSearches; categoryImages map (unsplash URLs) stays as static UI decoration; submit → `/search/results?q=` unchanged |
| `(main)/search/results` | `feed, products, creators, brands` | `/api/search?q=…&type=…` per active tab (all/videos/creators/brands/products), with loading state; keep tabs UI |
| `(main)/saved` | `feed` | `/api/saved` → videos grid; empty state "Save videos to see them here" |
| `(main)/activity` | local `events` array | `/api/notifications` (GET, existing) → map `type` (like/comment/follow/mention) to events with actor/video refs; empty state |
| `(main)/profile` | mock grid + tabs | posts: `/api/feed?creatorId=me.id`; saved: `/api/saved`; liked: `/api/users/[id]/liked`; keep `/api/me` fetch + tabs UI |
| `(main)/profile/edit` | `creators.maya`, socialLinks, fake save | Prefill from `/api/me` (+ creatorProfile via `/api/creators/[id]`); `save()` → `PATCH /api/me`; keep toast + `router.back()` |
| `(main)/profile/followers` + `/following` | `creators.maya` + filter | `/api/users/[id]/followers` / `/api/users/[id]/following` (id = current user from `/api/me`) |
| `(main)/video/[id]` | `feed.find(...)` | `/api/videos/[id]` → `{video}`; same not-found UI, `activeProduct` from `video.products[0]` |
| `(main)/video/[id]/comments` | `seedCommentsData[id]` | `/api/videos/[id]/comments` GET (exists) + POST (exists); pinned = `authorId === video.creator.id` (fetch video meta via `/api/videos/[id]`); keep local-optimistic posts |
| `(main)/category/[id]` | `categories.find`, `feed.filter` | `/api/categories` for name; `/api/feed?category=slug` for videos; keep client-side sorts |
| `(main)/brand/[id]` | `brandById`, `videosByBrand` | `/api/brands/[id]` |
| `(main)/creator/[id]` | `creatorById`, `videosByCreator` | `/api/creators/[id]` |
| `features/feed/components/FeedTabs` | `categories` from feed-data | Fetch `/api/categories` on mount (client); map `{id: slug, label: name}`; default `["all"]` while loading; keep mode toggle |
| `features/feed/components/CommentsSheet` | `seedCommentsData` | GET comments for `videoId` on open; POST new comment; optimistic append; pinned = video creator's comment |
| `features/feed/components/ReportSheet` | `reportReasons` from feed-data | `@/lib/constants`; submit → `POST /api/reports` with `videoId`; keep success toast |
| `features/feed/components/ProductSheet` | verify imports | If it reads `products` record, derive from the passed `product` prop only |

Follow the same pattern per page: client `useEffect` fetch + `useState` loading/error, or server component where the page is currently a server component — keep the existing server/client split (all these pages are `"use client"` today; retain that).

### 9.5 Grep gate (run before Phase 6)
```powershell
Get-ChildItem -Recurse src\app,src\components,src\features,src\hooks -Include *.tsx,*.ts | Select-String -Pattern 'from "@/features/feed"(?!/(components))' ...
```
Concretely: no file outside `src/features/feed/components` may import `feed-data` or the data symbols (`categories`, `creators`, `feed`, `products`, `trending*`, `searchResults`, `creatorById`, `brandById`, `videosByCreator`, `videosByBrand`, `reportReasons`, `seedCommentsData`). Verify with targeted greps for each symbol.

---

## 10. Phase 6 — Admin-app real-data wiring

Data source: **Supabase service-role** (`createAdminClient()` from `@/lib/supabase/admin`) — **server-side only** (`admin.ts` gets the `server-only` guard added in Phase 1). All queries are plain `.from("User"/"Video"/…)` without auth. Row types move from `Mock*` to local interfaces in each page.

**Client/server boundary (review fix):** admin pages are `"use client"` (retained from today). Reads happen in `useEffect` fetch → **server route handlers under `apps/admin/src/app/api/…`** (one per page group: counts, videos, users, reports, etc.) that use the service-role client server-side. Writes go through **server actions** in `apps/admin/src/lib/supabase/actions.ts` (e.g. `approveVideo`, `resolveReport`, `sendBroadcast`) or `PATCH`/`POST` to those admin route handlers. **No client component ever imports `@/lib/supabase/admin`** — that is enforced by the `server-only` guard and verified by grep. This is the same shape the main app uses today (`"use client"` page → `useEffect` fetch → `src/app/api/*` → Prisma/Supabase).

### Real-data pages

| Page | Source & query | Mutations | Empty state |
|---|---|---|---|
| `dashboard` | counts: `Video` (status PUBLISHED), `User`, `Report` (status `OPEN`), total views = sum `Video.viewCount`; `weeklyUploads`: `Video.createdAt` grouped by day, last 7; `recentActivity`: latest 10 of Videos + Users + Reports merged by createdAt | — | zeroes |
| `analytics` | `dailyActiveUsers` ≈ distinct `User.createdAt` per day (last 14d, labelled "new users"); `topCategories`: `Video` group by `categoryId` count; `topVideos`: `Video` order `likeCount desc` limit 5 | — | zeroes |
| `videos` | `Video` join creator + category, order `createdAt desc`, limit 100; tab filters → `.eq("status", …)` | Approve/remove/flag → `PATCH Video.status` (service-role), then refetch | "No videos yet" |
| `categories` | `Category` + `_count` videos (Prisma-style count via service-role: query Video grouped by categoryId, or count per category) | — | none |
| `moderation` | `Report` where `status = OPEN` (+ `Report.reason`); Videos tab can reuse flagged list | Resolve/dismiss → `PATCH Report.status`; Keep comment → resolve; Approve video → `PATCH Video.status = PUBLISHED`, Remove → `REMOVED` | "Queue is clear" |
| `reports` | `Report` join video + reporter, order `createdAt desc` | resolve/dismiss → `PATCH Report.status` | existing |
| `users` | `User` order `createdAt desc`, search by username/name; row = email, name, role, isVerified, counts | Suspend → `PATCH User.role = "SUSPENDED"`; verify badge → `PATCH isVerified` | existing |
| `creators` | `User` where `role = CREATOR`, join `CreatorProfile`, order `followerCount desc` | Verify/unverify → `PATCH isVerified` | existing |
| `brands` | `User` where `brandProfile != null`, join `BrandProfile` | Suspend/reinstate → `PATCH role` | existing |
| `notifications` | compose form → server action: fetch all user ids, then **one bulk `supabase.from("Notification").insert(rows)`** (chunked at 500/insert — no sequential per-user awaits) `type: "broadcast"`, title, body, `isRead: false`; list = latest 20 notifications | send; list = latest 20 notifications | existing |
| `feature-flags` | inline curated `flags` array (local state only, not persisted) | toggle/rollout inputs remain local | — |
| `profile` | name/email from `getCurrentUser()` (server); avatar initial | password change → `supabase.auth.updateUser({ password })` via server action; display name → `PATCH User.name` | — |

> **Column names VERIFIED in Prisma schema before writing** (`prisma/schema.prisma`, checked 2026-08-03): `Video.status` enum values `PENDING/PUBLISHED/FLAGGED/REMOVED` (default `PENDING`); `Report.status` enum `OPEN/RESOLVED/DISMISSED` (**default `OPEN`, not `PENDING`**); `Notification` fields are `type`, `title`, `body`, `userId`, **`isRead`** (not `read`); `CmsPage`, `AuditLog`, `AppSetting` models **already exist** (so the "Not available" shells below for `cms` and `audit-logs` are a phase-scoping choice, NOT a missing-table case — note this in the page shells). Adjust all queries to these exact names. `Report.status = "OPEN"` replaces every `status = pending` in the plan (dashboard, moderation, reports).

### "Not available in Phase 1" pages (static shell)
`cms`, `backup`, `maintenance`, `health`, `storage`, `security`, `settings`, `api-keys`, `support`, `audit-logs`:
```tsx
import { PageHeader } from "@/components/admin/PageHeader";

export default function CmsPagesPage() {
  return (
    <>
      <PageHeader title="CMS Pages" description="Static content pages shown in the app" />
      <p className="rounded-rmd border border-line bg-surface py-12 text-center text-label text-ink-3">
        Not available in Phase 1. This section ships with the CMS milestone.
      </p>
    </>
  );
}
```
(Per-page one-liner description; keep route + sidebar entries so navigation never 404s.)

**Grep gate:** zero `@/lib/mock` references in `apps/admin`.

---

## 11. Phase 7 — Delete mock data

```powershell
git rm src/lib/mock/admin.ts          # then Remove-Item src/lib/mock (empty dir)
git rm src/features/feed/feed-data.ts
```
Rewrite `src/features/feed/index.ts` to export only components:
```ts
export { VideoFeed } from "./components/VideoFeed";
export { FeedTabs } from "./components/FeedTabs";
export { CommentsSheet } from "./components/CommentsSheet";
export { ReportSheet } from "./components/ReportSheet";
export { ProductSheet } from "./components/ProductSheet";
```
> Verify the current index exports (components + data) and that nothing else imports `searchResults` (subagent confirmed: no consumers).

---

## 12. Phase 8 — Verification

1. **Zero-mock greps** (both apps):
   - `src/features/feed/feed-data` — only the deleted file (zero hits after removal)
   - `@/lib/mock` — zero in main app and admin
   - `from "@/features/feed"` — only component names (`VideoFeed|FeedTabs|CommentsSheet|ReportSheet|ProductSheet`)
   - data symbols (`seedCommentsData|trendingCreators|trendingSearches|creatorById|videosByCreator|brandById|videosByBrand|searchResults`) — zero outside constants file
2. `npm run typecheck` — root; `npm run typecheck` — apps/admin
3. `npm run lint` — root; `npm run lint` — apps/admin
4. **Builds in temp copy** (OneDrive blocker): copy repo to `C:\Users\venug\AppData\Local\Temp\opencode\buildcheck\`, `npm ci` + `npm run build` (root), `npm install` + `npm run build` in `apps/admin`
5. **Dev smoke test**: main on :3000, admin on :3001; seed data present; flows: admin login → dashboard counts; feed (foryou/following/category) renders videos; discover/trending/search/results; profile tabs; saved empty state; video detail + comments post; report submit; creator/brand/category pages; profile edit PATCH; `/admin*` redirect on :3000 → admin UI on :3001.
6. **`supabase get_advisors`** — confirm no new security advisories (RLS untouched; service-role confined to server code in admin app).

---

## 13. Phase 9 — Docs + deploy handoff

- `AGENTS.md`: architecture section → add `apps/admin/` (stack, ports, env, deploy note).
- README (if it documents routes/admin): update admin location.
- Update spec checklist → mark phases complete (or add an implementation-status section).

### User (Vercel) handoff checklist
1. Vercel project #2 `getnayi-admin`: root directory `apps/admin`, framework Next.js.
2. Env vars (both projects): `NEXT_PUBLIC_SUPABASE_URL`, `NEXT_PUBLIC_SUPABASE_ANON_KEY`, `SUPABASE_SERVICE_ROLE_KEY`; admin project also `NEXT_PUBLIC_SITE_URL=https://admin.getnayi.com`, `NEXT_PUBLIC_MAIN_SITE_URL=https://getnayi.com`; main project `NEXT_PUBLIC_ADMIN_URL=https://admin.getnayi.com`.
3. Domain: `admin.getnayi.com` → project #2.
4. Deploy both; verify redirect: `https://getnayi.com/admin/dashboard` → `https://admin.getnayi.com/dashboard` serves the admin UI.

---

## 14. Rollback

- Each phase is one commit → `git revert <phase-commit>` restores the previous state; mocks deleted last so revert of Phase 7 instantly restores mock data if wiring regresses.
- Keep `apps/admin` out of the main app's `next build` (Vercel root-dir isolation) — no monorepo build config changes needed.
- Redirect is inert if `apps/admin` deploy is down: browsers land on a 404 at admin.getnayi.com. **Mitigation:** Next.js redirect default is 307 (non-cached) so rolling back the main-app middleware commit instantly restores old behavior; keep redirect gated on `NEXT_PUBLIC_ADMIN_URL` being set (it is unset in main-app production until admin is live — see Phase 8 env note), so old `/admin` 404s locally before the admin deploy exists.

---

## 15. Risks & mitigations

| Risk | Mitigation |
|---|---|
| OneDrive `.next` build failure | All builds in `buildcheck` temp copy (proven approach) |
| FK/relation name drift in Supabase queries (`User!Video_creatorId_fkey`, Follow/Like/Save relations) | Mirror verified `/api/feed` patterns; verify via `supabase list_tables verbose` before writing each route |
| `Notification`/`Report`/`Video.status` enum drift | Check Prisma schema + live DB before Phase 6 queries |
| Cross-domain cookies (admin.getnayi.com can't read getnayi.com session) | By design: admin app has its own login; shared Supabase auth backend |
| Redirect to down admin app | 307 (non-cached) → rolling back main middleware commit restores immediately; gate on `NEXT_PUBLIC_ADMIN_URL` set |
| Mock regression mid-wiring | Mocks deleted last; grep gates between phases |
| `ReportSheet`/`FeedTabs` shape mismatches | Verify current component props before editing (both read from feed-data today) |

---

## 16. Taste decisions to confirm

1. **"Not available in Phase 1"** scope for: cms, backup, maintenance, health, storage, security, settings, api-keys, support, audit-logs (10 pages, static shells). Feature-flags kept as local-only UI. — *Alternative: hide these sidebar entries entirely.* I chose keep-with-shell (sidebar matches spec's wireframe).
2. **trendingSearches/reportReasons** survive as curated constants (product copy, not mock data). — *Alternative: delete entirely; search page shows empty suggestions.*
3. **Admin app has no Prisma** — service-role Supabase only.
4. **`/admin*` handling — redirect (DECIDED 2026-08-03: option A).** Both external reviewers (Claude subagent + Codex) independently flagged the original rewrite plan as the single highest-risk decision: (a) the rewrite mints `https://admin.getnayi.com/admin/dashboard` but the admin app strips `/admin`, so the route 404s unless the admin app also keeps the prefix; (b) every client-side link/redirect in the admin app is root-relative (`/dashboard`) after prefix-strip, so once the first rewrite loads, in-app navigation resolves against getnayi.com → main-app 404; (c) `_next/static` + cookies + server actions break because the browser origin stays on the main domain. Spec prose (L15, L145) actually says "redirect." **User decision: option A — redirect** (`NextResponse.redirect`, 307, query string preserved). URL bar shows admin.getnayi.com; old `/admin*` links/bookmarks bounce to the subdomain. Rejected: B (rewrite + basePath — fragile RSC/assets under external rewrite, contradicts prefix-strip) and C (rewrite as-is — broken).
5. **Activity page** sources from `/api/notifications` (existing model) rather than a new events table.

---

## 17. Decision audit trail (autoplan review, 2026-08-03)

Review run: gstack autoplan (CEO + design + eng + DX) with two independent outside voices (Claude subagent, Codex exec). All findings verified against the actual codebase before applying.

### Auto-decided fixes — APPLIED to this plan
| # | Finding | Fix |
|---|---|---|
| 1 | `apps/admin/src/middleware.ts` isAdmin DB check used the **anon** client — RLS would block it (main app already uses a service-role fallback; anon `User` reads are RLS-gated) | Rewrote to claims-first (`app_metadata.isAdmin`/`role`) + **service-role** DB fallback, mirroring `src/middleware.ts:62-90`; non-admin bounced to main site `?from=admin` |
| 2 | `signInAsAdmin` was **fail-open** — a profile-query error returned null profile and let a non-admin through | Made fail-closed: `profileErr || !profile || !isAdmin` → sign out + error |
| 3 | Service-role key exposure — admin pages are `"use client"` (verified) and Phase 6 ran service-role queries from them; `admin.ts` copied from root has **no `server-only` guard** | Added `import "server-only"` to copied `admin.ts`; documented strict client/server boundary (reads via admin API routes, writes via server actions); grep gate: no `"use client"` file imports `@/lib/supabase/admin` |
| 4 | Phase 6 schema drift — plan said `Report.status` `PENDING`, `Notification.read`; actual schema: `Report.status` default **`OPEN`**, `Notification.isRead` | Corrected all queries; added verified-column table (Video enum, Report enum, Notification fields, CmsPage/AuditLog/AppSetting exist) |
| 5 | `cms`/`audit-logs` shells mislabeled "no backing table" — `CmsPage`/`AuditLog` models **exist** in schema | Re-worded shells as phase-scoping choice, not missing-table |
| 6 | Broadcast notifications: sequential per-user insert capped at 500 | One bulk insert (chunked 500) `isRead: false`; no arbitrary user cap |
| 7 | New dynamic routes used sync `params.id` — Next 15.5 requires `await params` (`Promise<{id}>`), matching existing `users/[id]` | Added Next 15 rule + awaited-Promise snippet for all new dynamic handlers |
| 8 | `/api/trending` returned only videos+products; spec requires top creators + top brands | Added `topCreators` + `topBrands` queries; discover/trending pages updated to consume them |
| 9 | (Both reviewers) `/admin*` **rewrite** mints `/admin/...` onto a prefix-stripped admin app → 404 + broken client nav | **User decision (2026-08-03): redirect** — §8 rewritten to `NextResponse.redirect` (307, query preserved), §14 rollback, §15 risks, §16.4 updated |

### Reviewer verdicts
- **Claude subagent:** plan premise sound (spec-approved); flagged rewrite, fail-open auth, service-role-in-client, spec-gap on trending/creators; recommended redirect + server-only boundary.
- **Codex (0.145.0):** Consistency 4/10, Feasibility 5/10 — top risks: rewrite path/query corruption, `_next` assets/cookies under rewrite, service-role in client components, admin middleware anon check. Independent convergence with Claude on all four.
- **Consensus:** both voices independently identified the same 4 highest-severity items (rewrite, fail-open, service-role bundling, anon middleware check). All four are now resolved: first three fixed in-plan; the rewrite decision was escalated and the user chose **redirect (option A)** — applied to §8/§14/§15/§16.4.

### Not changed (auto-accepted)
- Admin app Prisma-free (service-role only) — matches AGENTS.md trajectory, both reviewers OK.
- Mocks deleted last with grep gates — no reviewer objection.
- `feature-flags` local-only array; `trendingSearches`/`reportReasons` as curated constants — accepted; spec allowed "derive or drop," constants are product copy.

---

*Plan approved — Phase 0 (preflight) starts with: seed check, admin flag check, env additions.*
