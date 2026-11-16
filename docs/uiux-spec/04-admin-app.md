# 04 — Admin App (Getnayi Admin · `apps/admin`)

Standalone Next.js 16 App Router app for Getnayi staff. One repo, two Vercel projects: the main app serves getnayi.com, `apps/admin` serves **admin.getnayi.com** (local: `cd apps/admin && npm run dev` → :3001). It shares the main site's Supabase project/auth but uses its **own session layer** — every read/write on the panel goes through a service-role server client (`apps/admin/src/lib/supabase/admin.ts`, `server-only`); admin pages are `"use client"` screens that call the app's own REST routes (`apps/admin/src/app/api/**`), while auth/MFA flows are React server actions (`apps/admin/src/lib/supabase/actions.ts`). Schema is the shared `supabase/migrations/` Postgres (camelCase tables like `Report`, `Video`, `CmsPage`) plus admin-only tables `admin_audit_log` / security events.

> **Reconciliation (2026-11-14, EGM consolidated review):** this reference is a
> snapshot, not a complete inventory. Verified corrections:
> - Counts: the codebase has **53 panel `page.tsx` + root redirect** (≈54)
>   and **80 `/api` route files**, not 48 screens / 60 routes. The sidebar has
>   **6 groups / 48 items** (labels: Overview+Retention; Content & Discovery;
>   Messaging; System & Security; …), not 7/34.
> - Screens documented but **not present** in code: `/cms` (CMS lives at
>   `/content`), `/feature-flags`, `/api-keys`, `/backup`, `/support`.
>   Screens present but absent from this doc: `/campaigns`, `/content`,
>   `/ops/*` (admins/feed/incidents/monitor/payments/privacy/subscriptions),
>   `/legal/enforcement`, `/notifications/{overview,devices,queue}`,
>   `/security/rate-limits`.
> - API map: `/api/cms`, `/api/cms/[id]`, `/api/feature-flags` do not exist
>   (real: `/api/cms/pages[/id]`, `/api/cms/media[/id]`); unmapped live routes
>   include `/api/campaigns*`, `/api/content*`, `/api/ops/*`,
>   `/api/admin-rate-limits`, `/api/me/change-password`,
>   `/api/notifications/{overview,devices,queue}`,
>   `/api/settings/brand-features`, `/api/deal-categories/[id]/slots/[slotId]/release`.
> - Deal Slots: the launcher reads `/api/deal-categories/[id]` and the Sheet
>   opens; Release is wired (`POST …/slots/[slotId]/release`). Both the table
>   and drift note 2 are partly stale.
> - Legal create-sheet toggles ARE functional (bound state sent in POST);
>   maintenance windows ARE persisted via `/api/maintenance` — drift note 3 is
>   wrong on both.
> - `useAdminList`/`useAdminAction` do **not** exist; `requireAdmin()` bounces
>   to `/login?next=/dashboard&error=unauthorized`; the gate token is
>   single-use only when `kvConfigured()` (Upstash); login-OTP fallback
>   triggers on Turnstile verify failure.
> - Helpers/terms this doc relies on but that live elsewhere: `logAdminAction`
>   (`src/lib/audit.ts`), `requireAdminWithRateLimit` (`src/lib/session.ts`),
>   `createAdminClient` (`src/lib/supabase/admin.ts`).
> - **Live census 2026-11-14:** `Deal` / `DealSlot` are empty (2 `DealCategory`
>   rows only) — the deals admin UI is live but has never managed a real deal;
>   `notification_campaigns` is also empty (0 rows), so the campaign console has
>   never processed a live campaign. The console pages are correct; there is
>   simply no production data in them yet.

## Access & session model (code: `src/proxy.ts`, `src/lib/routes.ts`, `src/lib/supabase/actions.ts`)

Ordered checks the app enforces before any panel page renders:

| # | Check | Cookie | Failure behavior |
|---|-------|--------|------------------|
| 0 | **Gate ticket** | `gn_admin_gate` | No valid cookie → panel routes return a **404, not a redirect** (`src/proxy.ts`); the app is also `noindex` + robots-disallowed, so without the ticket the panel does not exist observably. |
| 1 | **Session / role** | Supabase `sb-*` cookies | No session → `/login?next=…`. Session but not an admin → bounce offsite to the main app (`NEXT_PUBLIC_MAIN_SITE_URL`, https://getnayi.com) per both proxy and `requireAdmin()` (`src/lib/routes.ts`); an unauthorized API call surfaces `/login?next=/dashboard&error=unauthorized` again. |
| 2 | **TOTP step-up** | `gn_admin_mfa_pending` (5 min) → `gn_admin_mfa` (30 d) | Password OK + `totpEnabled` → held at `/login/mfa` until the pending cookie **and** a valid 6-digit code/recovery code arrive; success sets the 30-day HMAC verified cookie. |
| 3 | **Idle timeout** | `gn_admin_last_active` | Inactivity > `ADMIN_IDLE_TIMEOUT_SECONDS` (default 28800 = 8 h) → proxy clears `sb-*`, MFA and idle cookies → `/login`. |

Gate unlock, verified in code: **two-step POST → GET** — `POST /gate` with `Authorization: Bearer <ADMIN_ACCESS_KEY>` (key read from the header only, never from a URL) aligns the key in constant time under a 10 attempts / 10 min per-IP limit, mints a single-use, UA-bound 120 s token (`kvSet`, atomic `kvGetDel` claim), and 303-redirects to `/gate?token=…`; that GET consumes the token, sets a 24-hour, device-bound ticket (`exp`.`uaHash_SHA256`.`HMAC-SHA256(key)`), 303-redirects to `/dashboard`, and writes an `admin_audit_log` `gate_unlock` row (`src/app/gate/route.ts`; the UA-hash binding is what makes the ticket non-transferable). A bare `GET /gate` without a token redirects to `/gate/unlock`.

Sign-out (`signOutAdmin` server action) clears gate + MFA + idle cookies and redirects to the main site. Every mutating API route re-checks the session (`requireAdminOrResponse`) and writes `admin_audit_log` + security events, optionally firing `ALERT_WEBHOOK_URL` (`src/lib/security-log.ts`). CSP is set by the proxy on every response.

Panel shell (`src/app/(panel)/layout.tsx` + `src/components/admin/AdminSidebar.tsx`): fixed dark sidebar `w-60` (240 px), brand row ("G" tile + "Getnayi Admin", h-14), collapsible nav groups (chevron rotates −90° when collapsed; active item = `bg-white/8` + accent icon; `hidden lg:flex` — **desktop ≥1024 px only**). Sticky top bar h-14 with a "Super Admin" role chip (hidden <640 px) and a bell (`AdminBell`) that polls `GET /api/inbox` (open/escalated reports + `FLAGGED` video counts, merged 8-item recent list). Content column `max-w-6xl px-4`. Below `lg`, the sidebar is replaced by a hamburger button (`left-4 top-3.5`, `lg:hidden`) opening a 256 px overlay drawer (`bg-black/60` scrim; closes on scrim tap, ✕, or nav click).

Shared kit every screen reuses: `PageHeader` (title + description), `StatCard`, `DataTable` (columns/rows/virtual/empty; wrapped in `overflow-x-auto`, full sheet ≥640 px so it scrolls horizontally on phones), Radix **bottom sheets** (`src/lib/ui/Sheet.tsx`) for every modal incl. confirms, form atoms (`Field`, `inputClass`, `textareaClass`, `selectClass`, `Toggle` from `src/components/admin/form.tsx`), `Button`/`Badge`/`StatusBadge`/`PriorityBadge`/`Avatar`, and the list/action hooks `useAdminList` (debounced query, page state, error/`refetch`) and `useAdminAction` (busy key + error toasts per action).

Panel root `(panel)/page.tsx` is a redirect-only file: `/` → `/dashboard`. It is not a screen; all 45 panel screens live below.

Legend: route paths shown are panel routes under the `(panel)` group. "Sheet" = Radix bottom sheet modal. "Confirm?" marks whether a destructive modal gates the action.

## Screens (48)

### Login (`/login`) ◆
**Source:** `apps/admin/src/app/login/page.tsx`
Purpose: sign in staff (email/password, optional TOTP next step, silent email-OTP fallback). Public access screen (outside the gate's member-facing shell but still gated from the main site's copy of auth).
Layout: centered card (brand tile, "Sign in" heading), email + password fields, optional Turnstile widget, error line `role="alert"`, footer link back to main site. Reads `?next=…` target and `?error=unauthorized` banner.
| Element | Where | Type | Action | Destination | Confirmation? |
|---|---|---|---|---|---|
| Email + password inputs | card body | input | on submit → Supabase password auth (server) | `/dashboard` (or `?next`) | — |
| Turnstile widget | card body | widget | verifies token when `NEXT_PUBLIC_TURNSTILE_SITE_KEY` set; **site-key-missing guard** renders load-failed note instead of blocking | inline note | — |
| Continue | card | button | password OK → continueAfterPassword: TOTP admins get `gn_admin_mfa_pending` (5 min) → `/login/mfa`; others → dashboard | `/login/mfa` or `/dashboard` | — |
| OTP fallback | card | input (6 digits) | **silent fallback** after challenge fail/blocked: issues 6-digit email OTP (sha256'd KV, 5-min TTL; send ≤3/10 min, verify ≤10/10 min) → `verifyLoginOtp` | `/dashboard` | — |
| Non-admin submit | card | state | inline message "This account does not have admin access." | stays | — |

### Admin MFA verification (`/login/mfa`) ◆
**Source:** `apps/admin/src/app/login/mfa/page.tsx`
Purpose: second factor for TOTP admins after password success.
Layout: same centered card style; 6-digit TOTP field and a recovery-code field (`maxLength 32`); countdown note tied to the 5-min pending cookie; links back to `/login` on expiry.
| Element | Where | Type | Action | Destination | Confirmation? |
|---|---|---|---|---|---|
| TOTP / recovery inputs | card | input | `verifyMfa` server action (accepts authenticator code or recovery code); sets `gn_admin_mfa` (30 d, HMAC) | `/dashboard` or `?next` | — |
| Back to login | footer | link | abandons pending auth | `/login` | — |
Incorrect/expired code → inline error; expired pending cookie routes back to `/login`.

### Gate unlock (`/gate/unlock`) ◆
**Source:** `apps/admin/src/app/gate/unlock/page.tsx` (+ `src/app/gate/route.ts`)
Purpose: paste the secret `ADMIN_ACCESS_KEY` once per browser to mint the 24 h gate cookie. This is the *pre-auth* screen the /404-walled panel funnels staff through when opened fresh.
Layout: centered max-w-sm card (G tile, "Unlock admin", explainer "Paste your access key. It sets a cookie valid for 24h."), password-typed key input (`autoComplete="off"`), submit button, small print "Unlock lasts 24 hours on this browser."
| Element | Where | Type | Action | Destination | Confirmation? |
|---|---|---|---|---|---|
| Access key input | card | input | client `fetch` POST `/gate` with `Authorization: Bearer` header | — | — |
| Unlock | card | button | on 200 follows the redirect chain; sets `gn_admin_gate`; on 401 → "That key isn't valid."; on 429 → "Too many attempts. Wait 10 minutes…"; network fail → retry note | `/dashboard` | — |
Unlock via curl/HTTP works identically: `POST /gate` with the Bearer header (rate limit 10/10 min per IP) → follow the 303 to `/gate?token=…` (single-use, 120 s, UA-bound).

## Overview

### Dashboard (`/dashboard`) ◆
**Source:** `apps/admin/src/app/(panel)/dashboard/page.tsx`
Purpose: at-a-glance counts + fastest paths into heavy consoles.
Layout: PageHeader ("Dashboard"); StatCard strip fed by `GET /api/counts`; a counts bar chart visualizing the same counts by domain; quick actions grid (shortcuts into moderation/apps/users/notifications); recent activity list (latest audit entries).
| Element | Where | Type | Action | Destination | Confirmation? |
|---|---|---|---|---|---|
| Stat cards / bar chart | strip | link/chart | click-through on relevant tiles | owning console (e.g. Moderation) | — |
| Quick action tiles | grid | button | route push | `/moderation`, `/applications`, `/users`, `/notifications`, … | — |
| Recent activity rows | list | link | open source record / audit trail | varies | — |
| Header bell | topbar | poll + popover | badges unread inbox; popover lists open reports/flagged videos | `/reports/[id]`, `/moderation` | — |

### Analytics (`/analytics`) ◆
**Source:** `apps/admin/src/app/(panel)/analytics/page.tsx`
Purpose: engagement dashboard — DAU trend, category mix, top content.
Layout: PageHeader "Analytics"; DAU bar-chart section (per-day bars, `GET /api/analytics`); "Top categories" share-bar block; "Top videos" ranked table.
| Element | Where | Type | Action | Destination | Confirmation? |
|---|---|---|---|---|---|
| DAU bars / share bars | sections | chart (read-only) | — | — | — |
| Top videos rows | table | link | open the video record | `/videos` context | — |

## Content

### Videos (`/videos`) ◆
**Source:** `apps/admin/src/app/(panel)/videos/page.tsx`
Purpose: browse + moderate every video in the catalog.
Layout: PageHeader; filter controls (status/search); DataTable.
Table columns: **Video** (thumb + title), **Views**, **Likes**, **Status** (badge), **Uploaded** (+ row actions).
| Element | Where | Type | Action | Destination | Confirmation? |
|---|---|---|---|---|---|
| Row checkboxes + header checkbox | table | checkbox | builds bulk selection set; bar exposes bulk actions | `PATCH /api/videos/bulk` | per-action |
| Remove | row action | button | opens confirm Sheet; confirmed ⇒ removal request (collection endpoint — **no `/api/videos/[id]` route exists**) | `PATCH`/bulk against `/api/videos` | **Yes** (Sheet) |
| Bulk action bar | top of table | button group | applies status/feature changes to all selected (`ids[]`) | `PATCH /api/videos/bulk` | inline error if none selected |

### Deals (`/deals`) ◆
**Source:** `apps/admin/src/app/(panel)/deals/page.tsx`
Purpose: manage brand discount offers end-to-end (state machine enforced client- and server-side).
Layout: PageHeader; status filter chips `all / pending_review / active / draft / expired / archived` + search (debounced 250 ms); DataTable; "+ Create deal" button → Sheet.
Table columns: **Deal** (title + brand), **Discount** ("% off" accent or —), **Status** (`StatusBadge`), **Ends**, tap count/created + row actions.
State machine (`DEAL_TRANSITIONS` — exact):
| From | Allowed → |
|---|---|
| DRAFT | PENDING_REVIEW, ARCHIVED |
| PENDING_REVIEW | ACTIVE, DRAFT, ARCHIVED |
| ACTIVE | EXPIRED, ARCHIVED |
| EXPIRED | ACTIVE, ARCHIVED |
| ARCHIVED | — (terminal) |
Per-row buttons come from `STATUS_ACTIONS`: DRAFT → *Submit for review* / *Archive* (danger); PENDING_REVIEW → *Approve* / *Back to draft* / *Archive*; ACTIVE → *Expire* / *Archive*; EXPIRED → *Reactivate* / *Archive*; ARCHIVED → none.
| Element | Where | Type | Action | Destination | Confirmation? |
|---|---|---|---|---|---|
| Row actions (above map) | row / detail Sheet | button | `PATCH /api/deals/[id]` `{status}` | refetch | Archive rows are **danger-flagged** |
| Bulk bar | top table | checkbox + 3 buttons (**Approve →ACTIVE**, **Submit for review →PENDING_REVIEW**, **Archive →ARCHIVED**) | transitions validated against the map for *every* selected row, else inline "That transition is not legal for every selected deal." | `PATCH /api/deals/bulk` `{ids[],status}` | inline error |
| Create deal | header | Sheet form | fields: `title`, `url`, `brandId`, `mrp`, `salePrice`, `description`, `endsAt` (numeric fields optional ⇒ null) | `POST /api/deals` | inline error |
| Delete | detail | button | removes deal | `DELETE /api/deals/[id]` | **Yes** |

### Deal Slots (`/deal-categories`) ◆
**Source:** `apps/admin/src/app/(panel)/deal-categories/page.tsx` — nav label "Deal Slots"
Purpose: ordering/curation of slots brands' deals can target (deal-category CRUD).
Layout: PageHeader; DataTable of deal categories; create/edit Sheet; “Brand allocations” launcher (broken — see drift).
Table columns: category (name), slate details, counts, actions.
| Element | Where | Type | Action | Destination | Confirmation? |
|---|---|---|---|---|---|
| Create / edit | header / row | Sheet | create or rename/patch a deal category | `POST /api/deal-categories`, `PATCH /api/deal-categories/[id]` | inline error |
| Delete | row | button | deletes category | `DELETE /api/deal-categories/[id]` | **Yes** |
| Brand allocations | row | button | fetches `GET /api/deal-categories/[id]/slots` — **route does not exist**, Sheet never opens (`page.tsx:129`) | ✗ dead | — |
| Release (in slots Sheet) | dead Sheet row | button | **no onClick handler** — dead control | ✗ dead | — |

### Categories (`/categories`) ◆
**Source:** `apps/admin/src/app/(panel)/categories/page.tsx`
Purpose: main feed taxonomy (regular content categories, not deal slots).
Layout: PageHeader; DataTable of categories; create/edit Sheet; image and transfer flows per row.
Table columns: image thumb, category name, video count, created/actions.
| Element | Where | Type | Action | Destination | Confirmation? |
|---|---|---|---|---|---|
| Create / edit | header / row | Sheet | name/description fields | `POST /api/categories`, `PATCH /api/categories/[id]` | inline error |
| Set image | row | file upload | image upload with **≤5 MB** guard | `POST /api/categories/[id]/image` | size warn inline |
| Transfer videos | row | Sheet | choose target category; moves its videos | `POST /api/categories/[id]/transfer` | **Yes** |
| Delete | row | button | deletes category | `DELETE /api/categories/[id]` | **Yes** |

### Moderation (`/moderation`) ◆
**Source:** `apps/admin/src/app/(panel)/moderation/page.tsx`
Purpose: triage queue for flagged content and reports.
Layout: PageHeader; tabs **Videos** / **Reports**; per-tab queue list.
| Element | Where | Type | Action | Destination | Confirmation? |
|---|---|---|---|---|---|
| Tabs | top | tab | switches queue source (`GET /api/moderation` merged view) | self | — |
| Remove video | Videos tab row | button | takes flagged video down | `PATCH /api/moderation` | **Yes** (Sheet) |
| Dismiss report | Reports tab row | button | closes the report without action | `PATCH /api/reports` | **Yes** (Sheet) |
| Open report | row | link | detail workflow | `/reports/[id]` | — |

### Reports list (`/reports`) ◆
**Source:** `apps/admin/src/app/(panel)/reports/page.tsx`
Purpose: sortable registry of all reports (wider than the triage queue, incl. closed).
Layout: native HTML table (not `DataTable`), **sortable Date / Reason / Status** headers; pagination controls.
Table columns: Reporter, **Video** (thumb + title), **Reason**, **Status**, **Date**.
| Element | Where | Type | Action | Destination | Confirmation? |
|---|---|---|---|---|---|
| Column header | table | button | toggles asc/desc sort | self | — |
| Pagination | footer | button | prev/next page | self (`GET /api/reports`) | — |
| Row | table | link | opens workflow page | `/reports/[id]` | — |

### Report detail (`/reports/[id]`) ◆
**Source:** `apps/admin/src/app/(panel)/reports/[id]/page.tsx`
Purpose: resolve one report with full context + audit history.
Layout: `lg:grid-cols-3` collapsing to one column on phones — ① report facts (reporter, reason, affected video preview), ② action panel, ③ audit history. A **hand-rolled modal** (not the shared Sheet) takes the note/reason for an action.
| Element | Where | Type | Action | Destination | Confirmation? |
|---|---|---|---|---|---|
| Resolve / Dismiss / Escalate / Reopen | action panel | button | status transitions; each opens the note modal (reason required) | `PATCH /api/reports` | **Yes** (note modal) |
| Audit history | right column | list | `GET /api/reports/[id]/audit` (read-only timeline) | — | — |

### Comments (`/comments`) ◆
**Source:** `apps/admin/src/app/(panel)/comments/page.tsx`
Purpose: moderation of comment threads in bulk.
Layout: PageHeader; DataTable + bulk bar.
Table columns: Comment (body), Video, Author/User, Status, Date + row actions + checkboxes.
| Element | Where | Type | Action | Destination | Confirmation? |
|---|---|---|---|---|---|
| Bulk delete / restore | bulk bar (+ per-row variants) | button | soft delete/restore on selection | `PATCH /api/comments/bulk` (single rows: `PATCH`/`DELETE /api/comments`) | **Yes** |

### Uploads (`/uploads`) ◆
**Source:** `apps/admin/src/app/(panel)/uploads/page.tsx`
Purpose: Bunny ingestion + webhook health for creator uploads.
Layout: tabs **Uploads** / **Webhooks**.
Uploads columns: video/title, **Bunny GUID** + copy button, status, created. Webhooks list: guid, event type, status, timestamps + actions.
| Element | Where | Type | Action | Destination | Confirmation? |
|---|---|---|---|---|---|
| Copy GUID | Uploads row | button | clipboard copy | — | toast |
| Retry webhook / Reopen | Webhooks rows | button | re-deliver or return row to pending state | `GET /api/webhooks` + `PATCH /api/webhooks`; list `GET`/`PATCH /api/uploads` | inline |

## People

### Users (`/users`) ◆
**Source:** `apps/admin/src/app/(panel)/users/page.tsx`
Purpose: identity-level administration (roles, plans, status, hard delete).
Layout: search + DataTable + 4 detail Sheets.
Table columns: **User** (avatar + name), **Email**, **Role**, **Plan**, **Status**, **Joined** + role select inline + row action buttons.
| Element | Where | Type | Action | Destination | Confirmation? |
|---|---|---|---|---|---|
| Role select | row | select | immediate role PATCH | `PATCH /api/users` `{id,role}` | inline error |
| Plan | row | Sheet | **PLAN_ORDER pills** (FREE → PRO → GOLD → ELITE, `src/lib/plans.ts`) + reason textarea (**min 3 chars**) | `PATCH /api/users` (plan event) | — |
| Promote | row | Sheet | promote user (capability/role grant) with confirm fields | `POST /api/users` | **Yes** |
| Suspend | row | Sheet | suspend/reinstate with confirm | `PATCH /api/users` | **Yes** |
| Purge | row | Sheet | hard-delete — requires the operator to **type `PURGE`** exactly | `POST /api/users/[id]/purge` | **Yes** (typed confirm) |

### Creators (`/creators`) ◆
**Source:** `apps/admin/src/app/(panel)/creators/page.tsx`
Purpose: roster of `role=CREATOR` users (top 200 by followers, client-side `q` filter) with the verify badge control.
Layout: search field; DataTable.
Table columns: Creator (displayName/handle), Followers, Videos, Status, **Verified** toggle, Joined.
| Element | Where | Type | Action | Destination | Confirmation? |
|---|---|---|---|---|---|
| Verify toggle | row | toggle | flips `isVerified` (audited `user.verify.update`) | `PATCH /api/creators` `{id,isVerified}` | — |

### Promotions (`/promotions`) ◆
**Source:** `apps/admin/src/app/(panel)/promotions/page.tsx`
Purpose: review brand promotion requests.
Layout: tabs **PENDING** / **ALL**; decision queue rows.
Table columns: Promotion (title/type), Requested by, Status, Requested date + decide actions.
| Element | Where | Type | Action | Destination | Confirmation? |
|---|---|---|---|---|---|
| Decide (approve/reject) | row | button | decision action for that row | `POST /api/promotions/[id]/decide` | — |
| Decide button | row | state | **disabled when `currentAdminId === requestedBy`** (no self-approval) | stays | — |
| POST `/api/promotions` | — | endpoint | also accepts a create/re-request POST used by the queue | — | — |

### Brands (`/brands`) ◆
**Source:** `apps/admin/src/app/(panel)/brands/page.tsx`
Purpose: brand account oversight.
Layout: DataTable of brand users/profiles.
| Element | Where | Type | Action | Destination | Confirmation? |
|---|---|---|---|---|---|
| Suspend / Reinstate | row | button | flips brand account state | `PATCH /api/brands` | **Yes** |

### Brand Pilots (`/pilots`) ◆
**Source:** `apps/admin/src/app/(panel)/pilots/page.tsx`
Purpose: pilot program registry (limited role-outs with brands).
Layout: DataTable of pilots; row click → detail.
| Element | Where | Type | Action | Destination | Confirmation? |
|---|---|---|---|---|---|
| Create pilot | header | Sheet/form | creates pilot | `POST /api/pilots` | inline |
| Row | table | link | pilot detail | `/pilots/[id]` | — |

### Pilot detail (`/pilots/[id]`) ◆
**Source:** `apps/admin/src/app/(panel)/pilots/[id]/page.tsx`
Purpose: advance one pilot and manage its product roster.
Layout: pilot summary + timeline + products section.
| Element | Where | Type | Action | Destination | Confirmation? |
|---|---|---|---|---|---|
| Status | header | Sheet | transition buttons **Approve → Activate → Complete**, plus **Reject** | `PATCH /api/pilots/[id]` | **Yes** |
| Add product | products section | form/button | attaches a product to the pilot | `POST /api/pilots/[id]/products` | — |
| Remove product | products row | button | detaches product | `DELETE /api/pilots/[id]/products` | **Yes** |

## Applications

### Applications (`/applications`) ◆
**Source:** `apps/admin/src/app/(panel)/applications/page.tsx`
Purpose: consent-gated onboarding request console — creator applications **and Elite grant requests** (both key off `src/lib/entitlements.ts`'s capability rule).
Layout: kind/state filter pills — reviewable states are exactly `{PENDING, REVIEW, REQUESTED}`; queue cards/rows per kind.
| Element | Where | Type | Action | Destination | Confirmation? |
|---|---|---|---|---|---|
| Approve ( Elite grant) | row | Sheet | **duration presets 30 / 90 / 180 / 270 / 365 d** + custom **1–3660** with **live end-date preview**; FREE holders apply instantly, PRO/GOLD holders get an OFFERED row until they accept | `POST /api/applications/[kind]/[id]` | inline |
| Reject | row | button | sends feedback/rejection (grant row keeps re-request path) | `POST /api/applications/[kind]/[id]` | inline |
| Stale row | any | state | **409** middle-guard: if the underlying status changed while the sheet was open, an error toast tells the operator to refresh | refetch | — |

## Growth

### Retention · D7 (`/cohorts`) ◆
**Source:** `apps/admin/src/app/(panel)/cohorts/page.tsx`
Purpose: weekly retention snapshot.
Layout: 3 StatCards (D1/D7/D30-style cohorts or totals) fed by `GET /api/cohorts/d7`; read-only.
| Element | Where | Type | Action | Destination | Confirmation? |
|---|---|---|---|---|---|
| Cohort cards | strip | stat | none (read-only) | — | — |

### Brand Dashboard (`/brand-dashboard`) ◆
**Source:** `apps/admin/src/app/(panel)/brand-dashboard/page.tsx`
Purpose: brand-side metrics rollup.
Layout: **native table** (not `DataTable`) of brand records, `GET /api/brand-dashboard`; read-only.
| Element | Where | Type | Action | Destination | Confirmation? |
|---|---|---|---|---|---|
| Table rows | body | link | — | — | — |

### Referrals (`/referrals`) ◆
**Source:** `apps/admin/src/app/(panel)/referrals/page.tsx`
Purpose: referral funnel funnel-state overview.
Layout: funnel filter chips on top; two tables — referral **events** and participating **users**.
| Element | Where | Type | Action | Destination | Confirmation? |
|---|---|---|---|---|---|
| Funnel stage chips | top | chip | filters the tables | `GET /api/referrals` params | — |

### Waitlist (`/waitlist`) ◆ (historical only)
**Source:** `apps/admin/src/app/(panel)/waitlist/page.tsx`
Purpose: pre-signup waitlist export console; the in-app forms that wrote to it are gone, so entries are historical.
Layout: DataTable + CSV export control.
Table columns: email/handle, status, joined/date.
| Element | Where | Type | Action | Destination | Confirmation? |
|---|---|---|---|---|---|
| Export CSV | header | button | builds CSV **client-side** (no server round-trip) | download | — |

### Catalog (`/catalog`) — nav label “Catalog Dedupe” ◆
**Source:** `apps/admin/src/app/(panel)/catalog/page.tsx`
Purpose: product-tree dedupe console. Every deal/product row normalizes to `Product(urlHash, canonicalUrl)`; dedupe is expressed via `ProductLink.productId / isDupeOf`. Read-only audit surface.
Layout: 4 StatCards (**Products**, **Videos linked (page)**, **Deduped (isDupeOf)**, **Source** = fixed label "Product.urlHash"); search box (title/url/store, 250 ms debounce, resets page); DataTable; footer with counts + pagination (50/page).
Table columns: **Product** (title truncated + external link to `canonicalUrl`, new tab), **Store** (badge), **Category**, **Price** (`priceLabel`), **Videos** (`videoCount` = ProductLink aggregation), **Dupes** (warning-tinted pill when >0 else —), **Store clicks**, **Created**.
Empty state: "No products yet — ProductLink rows create Product via upsert_product_from_link".
| Element | Where | Type | Action | Destination | Confirmation? |
|---|---|---|---|---|---|
| Search | toolbar | input | query param `q` | `GET /api/catalog?q&page&limit=50` | — |
| Canonical URL title-link | row | external link | opens the product page in a new tab | external | — |
| Previous / Next | footer | button | page scroll (Next disabled at <50 rows) | self | — |

### Search Misses (`/search-misses`) ◆
**Source:** `apps/admin/src/app/(panel)/search-misses/page.tsx`
Purpose: queries users searched with no results (  content-gap signal).
Layout: DataTable of missed queries + filter/annotations.
| Element | Where | Type | Action | Destination | Confirmation? |
|---|---|---|---|---|---|
| Mark reviewed / annotate | row | control | persists annotation state | `PATCH /api/search-misses` | inline |

### Intent Funnel (`/intent`) ◆
**Source:** `apps/admin/src/app/(panel)/intent/page.tsx`
Purpose: 10-column funnel table across the record (entry → signup → first session etc.), one row per cohort/day — long horizontal scroll.
| Element | Where | Type | Action | Destination | Confirmation? |
|---|---|---|---|---|---|
| Table | body | table | read-only (`GET /api/intent`) | — | — |

## System

### Notifications (`/notifications`) ◆
**Source:** `apps/admin/src/app/(panel)/notifications/page.tsx`
Purpose: broadcast push/notification maintenance.
Layout: compose form (title/body/audience) + history table of sent broadcasts; `GET`/`POST /api/notifications`.
| Element | Where | Type | Action | Destination | Confirmation? |
|---|---|---|---|---|---|
| Send broadcast | compose | button | queue broadcast | `POST /api/notifications` | inline error |

### CMS Pages (`/cms`) ◆
**Source:** `apps/admin/src/app/(panel)/cms/page.tsx`
Purpose: static content pages (help, status…) editing.
Layout: DataTable of `CmsPage` rows; create/edit Sheet.
Table columns: title, slug, published toggle, updated.
| Element | Where | Type | Action | Destination | Confirmation? |
|---|---|---|---|---|---|
| Create / Edit | header / row | Sheet | page fields + body | `POST /api/cms`, `PATCH /api/cms/[id]` | inline |
| Publish toggle | row | toggle | flips published | `PATCH /api/cms/[id]` | — |
| Delete | row | button | removes page | `DELETE /api/cms/[id]` | **Yes** |

### Legal Documents (`/legal`) ◆
**Source:** `apps/admin/src/app/(panel)/legal/page.tsx`
Purpose: policy/consent docs registry + creation (feeds the main app’s consent gate).
Layout: status count strip (per doc-status counts); DataTable of docs; **create Sheet**.
Table columns: Title, Slug, Version, Status (`StatusBadge`), Updated.
| Element | Where | Type | Action | Destination | Confirmation? |
|---|---|---|---|---|---|
| Create | header | Sheet | title/slug/type form. **All three visible toggles — “Required”, “Requires acceptance”, “Notify users on publish” — are decorative**: hidden inputs always force `isRequired/requiresAcceptance/requiresNotification=on` and `requiresReacceptance=""` (drift note 3) | `POST /api/legal` | inline |
| Row | table | link | document workspace | `/legal/[id]` | — |

### Legal document detail (`/legal/[id]`) ◆
**Source:** `apps/admin/src/app/(panel)/legal/[id]/page.tsx`
Purpose: version workflow for one policy doc.
Layout: doc header + version timeline/status + content area + audit/status rail.
Workflow: **DRAFT → IN_REVIEW → APPROVED → Publish** (publish Sheet only at APPROVED), each with target-channel checkboxes in the publish Sheet; a preview Sheet renders the rendered body before publish.
| Element | Where | Type | Action | Destination | Confirmation? |
|---|---|---|---|---|---|
| New version | header | button/form | drafts a new version | `POST`-style action against `/api/legal/[id]/versions` (route exposes **GET** list) & version actions on `/api/legal/versions/[id]` (**POST** + **PATCH**) | inline |
| Submit for review / Approve | timeline | button | status transitions on the active version | `PATCH /api/legal/versions/[id]` | **Yes** |
| Publish | header | Sheet | channel checkboxes (which surfaces show the doc) + confirm | `PATCH /api/legal/[id]` | **Yes** |
| Preview | header | Sheet | renders body before publish | — | — |

### Legal Pending (`/legal-pending`) ◆
**Source:** `apps/admin/src/app/(panel)/legal-pending/page.tsx`
Purpose: who still owes consent — blocked vs prompted users.
Layout: StatCards **BLOCK**/**PROMPT** (+ totals) over a pending-users table; `GET /api/legal/pending`.
| Element | Where | Type | Action | Destination | Confirmation? |
|---|---|---|---|---|---|
| Table | body | table | read-only | — | — |

### Settings (`/settings`) ◆
**Source:** `apps/admin/src/app/(panel)/settings/page.tsx`
Purpose: site-wide settings.
Layout: field card (site name, contact email, default language, on/off toggles), Danger-zone card linking to maintenance.
| Element | Where | Type | Action | Destination | Confirmation? |
|---|---|---|---|---|---|
| Save | settings form | button | persists window | `POST /api/settings` (route exposes GET + POST) | inline |
| Danger zone | card | link | maintenance mode surface | `/maintenance` | — |

### Pricing (`/pricing`) ◆
**Source:** `apps/admin/src/app/(panel)/pricing/page.tsx`
Purpose: main-site pricing page content (plan list + social proof) — changes go live immediately.
Layout: offer field card + **draggable plan cards** + **draggable testimonials** + a sample/live-effect warning banner.
| Element | Where | Type | Action | Destination | Confirmation? |
|---|---|---|---|---|---|
| Card/testimonial rows | lists | drag handle | reorder persisted as array order | — | — |
| Save | toolbar | button | writes whole pricing document | `POST /api/pricing` (GET + POST) | inline |
| Sample/intent warning | banner | static | reminds these edits alter the public pricing page | — | — |

### Feature Flags (`/feature-flags`) ◆
**Source:** `apps/admin/src/app/(panel)/feature-flags/page.tsx`
Purpose: staged rollout controls.
Layout: table rows per flag: key/label, rollout **%** input, enable **Toggle**. **No save button — save onBlur**.
| Element | Where | Type | Action | Destination | Confirmation? |
|---|---|---|---|---|---|
| Rollout % | row | number input | commit on blur | `POST /api/feature-flags` | inline |
| Toggle | row | toggle | flip flag | `POST /api/feature-flags` | — |

### Storage (`/storage`) ◆
**Source:** `apps/admin/src/app/(panel)/storage/page.tsx` (+ `StorageClient.tsx`)
Purpose: Bunny bandwidth/space monitoring. Read-only.
Layout: 3 StatCards (storage, bandwidth, uploads…) + top-8 objects table with usage **bars**; `GET /api/storage` (also re-polled from Backup page).
| Element | Where | Type | Action | Destination | Confirmation? |
|---|---|---|---|---|---|
| Cards/bars | body | stat/table | — | — | — |

### Audit Logs (`/audit-logs`) ◆
**Source:** `apps/admin/src/app/(panel)/audit-logs/page.tsx`
Purpose: every admin action ever (insertions from `logAdminAction`).
Layout: filter chips (by action/entity) + DataTable.
Table columns: When (timestamp), Admin, Action, Entity/Target, Detail/before-after.
| Element | Where | Type | Action | Destination | Confirmation? |
|---|---|---|---|---|---|
| Filter chips | toolbar | chip | narrows list | `GET /api/audit-logs` params | — |

### Security (`/security`) ◆
**Source:** `apps/admin/src/app/(panel)/security/page.tsx`
Purpose: MFA enrollment/lockout + security event explorer.
Layout, top→bottom: 5 stat cards (failed logins, rate-limit blocks, etc.), **MFA section** (per-admin state + disable flow via server actions `disableMfa`/`generateMfaRecoveryCodes` in `src/lib/supabase/actions.ts`, each behind a bottom-sheet confirm), 19 filter chips (event-filter), security events DataTable. `GET /api/security-events`.
| Element | Where | Type | Action | Destination | Confirmation? |
|---|---|---|---|---|---|
| Disable MFA | MFA row | button | bottom-sheet confirms; then disables that admin's TOTP | server action | **Yes** (Sheet) |
| Regenerate recovery codes | MFA section | button | issues new codes for an admin | server action | **Yes** |
| Filter chips | toolbar | chip ×19 | filter the event table | `GET /api/security-events` params | — |

### System Health (`/health`) ◆
**Source:** `apps/admin/src/app/(panel)/health/page.tsx` + `HealthClient`
Purpose: live dependency probe (DB, Supabase auth, Bunny, Upstash, mail).
Layout: overall banner + per-check cards; **auto-polls every 30 s**.
| Element | Where | Type | Action | Destination | Confirmation? |
|---|---|---|---|---|---|
| Refresh | card | poll/auto | re-run checks | `GET /api/health/detailed` (only health route) | — |

### Scaling Alerts (`/scaling`) ◆
**Source:** `apps/admin/src/app/(panel)/scaling/page.tsx`
Purpose: capacity watch — sparklines + alert/trigger tables.
Layout: sparkline charts (trend views), a triggers table (per-alert threshold/condition), and an alerts list.
| Element | Where | Type | Action | Destination | Confirmation? |
|---|---|---|---|---|---|
| Charts/tables | body | chart/table | read-only (`GET /api/scaling`) | — | — |

### Push Health (`/push-health`) ◆
**Source:** `apps/admin/src/app/(panel)/push-health/page.tsx`
Purpose: push subscription/delivery reliability.
Layout: stat tiles + delivery breakdown (sent/failed/clicked), `GET /api/push-health`.
| Element | Where | Type | Action | Destination | Confirmation? |
|---|---|---|---|---|---|
| Stats/table | body | stat/table | read-only | — | — |

### API Keys (`/api-keys`) ◆ (intentional empty state)
**Source:** `apps/admin/src/app/(panel)/api-keys/page.tsx`
Purpose/docs: there is **no API-key store** in this product; the screen is a static empty-state card explaining exactly that (copy is intentional, not a broken list).
| Element | Where | Type | Action | Destination | Confirmation? |
|---|---|---|---|---|---|
| — | — | — | no interactive elements | — | — |

### Backup (`/backup`) ◆
**Source:** `apps/admin/src/app/(panel)/backup/page.tsx`
Purpose: manual-backup explainer for free-tier Supabase (no automation shipped).
Layout: same stat tiles re-polled from `GET /api/storage` + a disabled action button.
| Element | Where | Type | Action | Destination | Confirmation? |
|---|---|---|---|---|---|
| “Back up now” | card | button | **permanently disabled** (docs copy explains manual export instead) | — | Yes, but inert |

### Maintenance (`/maintenance`) ◆
**Source:** `apps/admin/src/app/(panel)/maintenance/page.tsx`
Purpose: throw the 503 kill switch (drives `MAINTENANCE_MODE`/`AppSetting.maintenance_mode` checked in the main app's `src/proxy.ts`, not gating admin itself).
Layout: mode switch + message textarea + schedule windows Sheet (its Cancel button is **decorative** — windows are not persisted).
| Element | Where | Type | Action | Destination | Confirmation? |
|---|---|---|---|---|---|
| Mode switch | card | toggle | flips maintenance mode | `POST /api/maintenance` (GET + POST) | **Yes** |
| Save message | card | button/text | persists banner text | `POST /api/maintenance` | inline |
| Schedule window | Sheet | form | decorative only | — | — |

## Account

### Profile (`/profile`) ◆
**Source:** `apps/admin/src/app/(panel)/profile/page.tsx`
Purpose: current admin’s own record (name edit + identity).
Layout: avatar + read-only email/username/verified, editable **display name** (2–50 chars, NFKC-clean per `PATCH /api/me`), pointers to `/security` for MFA.
| Element | Where | Type | Action | Destination | Confirmation? |
|---|---|---|---|---|---|
| Name input | form | input | on save, validation 2–50 or inline error | `PATCH /api/me` | inline |
| Security link | card | link | MFA setup/disable | `/security` | — |

### Support Tickets (`/support`) ◆ (intentional empty state)
**Source:** `apps/admin/src/app/(panel)/support/page.tsx`
Purpose: no ticket store exists in Phase 1 — static empty state (LifeBuoy icon + explainer copy, same posture as `/api-keys`).
| Element | Where | Type | Action | Destination | Confirmation? |
|---|---|---|---|---|---|
| — | — | — | no interactive elements | — | — |

## Full click-tree index

```
getnayi.com (main app)
└── admin.getnayi.com — apps/admin
    ├── 404-for-crawlers-without-gate-cookie (proxy)
    ├── POST /gate (Authorization: Bearer key) → 303 /gate?token=<single-use> → GET: set 24h ticket → /dashboard   [10 attempts / 10 min / IP]
    ├── /gate/unlock            Paste-key form (POSTs /gate with the Bearer header)
    ├── /login ─► password + Turnstile ─┬─► /dashboard        (plain admin)
    │    └─ TOTP admins ─► /login/mfa ─► /dashboard          (pending cookie 5 min → verified 30 d)
    └── / (panel root) ─redirect─► /dashboard

 Sidebar (groups collapsible; exact labels/icons from src/components/admin/AdminSidebar.tsx)
 ├── Overview
 │    ├── /dashboard   Dashboard
 │    └── /analytics   Analytics
 ├── Content
 │    ├── /videos           Videos
 │    ├── /deals            Deals
 │    ├── /deal-categories  Deal Slots        (+ /no detail route — allocations Sheet is dead)
 │    ├── /categories       Categories
 │    ├── /moderation       Moderation        (tabs Videos | Reports)
 │    ├── /reports          Reports           └ /reports/[id] (row click)
 │    ├── /comments         Comments
 │    └── /uploads          Uploads           (tabs Uploads | Webhooks)
 ├── People
 │    ├── /users        Users
 │    ├── /creators     Creators
 │    ├── /promotions   Promotions        (tabs PENDING | ALL)
 │    ├── /brands       Brands
 │    └── /pilots       Brand Pilots      └ /pilots/[id] (row click)
 ├── Applications
 │    └── /applications  Applications      (creator apps + Elite grants)
 ├── Growth
 │    ├── /cohorts           Retention · D7
 │    ├── /brand-dashboard   Brand Dashboard
 │    ├── /referrals         Referrals
 │    ├── /waitlist          Waitlist         (historical)
 │    ├── /catalog           Catalog Dedupe
 │    ├── /search-misses     Search Misses
 │    └── /intent            Intent Funnel
 ├── System
 │    ├── /notifications     Notifications
 │    ├── /cms               CMS Pages
 │    ├── /legal             Legal Documents  └ /legal/[id] (row click; version workflow)
 │    ├── /settings          Settings
 │    ├── /pricing           Pricing
 │    ├── /feature-flags     Feature Flags
 │    ├── /storage           Storage
 │    ├── /audit-logs        Audit Logs
 │    ├── /health            System Health    (30 s auto-poll)
 │    ├── /scaling           Scaling Alerts
 │    ├── /push-health       Push Health
 │    ├── /legal-pending     Legal Pending
 │    ├── /api-keys          API Keys         (static empty state)
 │    ├── /security          Security         (MFA + events)
 │    ├── /backup            Backup           (button disabled)
 │    └── /maintenance       Maintenance
 └── Account
      ├── /profile   Profile
      └── /support   Support Tickets  (static empty state)
```

Route order note: the "System" group order above matches `AdminSidebar.tsx` (Notifications → CMS → Legal → Settings → Pricing → Feature Flags → Storage → Audit Logs → Health → Scaling → Push Health → Legal Pending → API Keys → Security → Backup → Maintenance).

## API route map

60 REST route files under `apps/admin/src/app/api` (verbs = handlers exported in the route file). Session enforced per route via `requireAdminOrResponse`; mutations append `admin_audit_log` + optional `ALERT_WEBHOOK_URL` security events.

| Route | Verbs | Consumed by |
|---|---|---|
| `/api/analytics` | GET | Analytics |
| `/api/audit-logs` | GET | Audit Logs (+Dashboard activity) |
| `/api/brand-dashboard` | GET | Brand Dashboard |
| `/api/applications` | GET | Applications |
| `/api/applications/[kind]/[id]` | POST | Applications (decide; 409 guard) |
| `/api/brands` | GET, PATCH | Brands |
| `/api/catalog` | GET | Catalog (q/page/limit) |
| `/api/cohorts/d7` | GET | Retention · D7 |
| `/api/counts` | GET | Dashboard strip/chart |
| `/api/cms` | GET, POST | CMS Pages |
| `/api/cms/[id]` | PATCH, DELETE | CMS Pages (edit/publish/delete) |
| `/api/comments` | GET, DELETE, PATCH | Comments (row restore/delete) |
| `/api/comments/bulk` | PATCH | Comments (bulk delete/restore) |
| `/api/creators` | GET, PATCH | Creators (verify toggle) |
| `/api/categories` | GET, POST | Categories (create) |
| `/api/categories/[id]` | PATCH, DELETE | Categories (edit/delete) |
| `/api/categories/[id]/image` | POST | Categories (≤5 MB image) |
| `/api/categories/[id]/transfer` | POST | Categories (move videos) |
| `/api/deal-categories` | GET, POST | Deal Slots (list/create) |
| `/api/deal-categories/[id]` | GET, PATCH, DELETE | Deal Slots |
| `/api/deals` | GET, POST | Deals (list/create) |
| `/api/deals/[id]` | GET, PATCH, DELETE | Deals (status machine/delete) |
| `/api/deals/bulk` | PATCH | Deals (bulk 3 actions) |
| `/api/feature-flags` | GET, POST | Feature Flags |
| `/api/health/detailed` | GET | System Health |
| `/api/inbox` | GET | Header bell (unread + 8 recent) |
| `/api/intent` | GET | Intent Funnel |
| `/api/legal` | GET, POST | Legal Documents |
| `/api/legal/[id]` | GET, PATCH | Legal detail (publish) |
| `/api/legal/[id]/versions` | GET | Legal detail (version list) |
| `/api/legal/versions/[id]` | POST, PATCH | Legal detail (version actions/transitions) |
| `/api/legal/pending` | GET | Legal Pending |
| `/api/maintenance` | GET, POST | Maintenance |
| `/api/me` | GET, PATCH | Profile |
| `/api/moderation` | GET, PATCH | Moderation |
| `/api/notifications` | GET, POST | Notifications |
| `/api/pilots` | GET, POST | Brand Pilots (list/create) |
| `/api/pilots/[id]` | GET, PATCH | Pilot detail (status) |
| `/api/pilots/[id]/products` | POST, DELETE | Pilot detail (roster) |
| `/api/pricing` | GET, POST | Pricing |
| `/api/promotions` | GET, POST | Promotions |
| `/api/promotions/[id]/decide` | POST | Promotions (decide) |
| `/api/push-health` | GET | Push Health |
| `/api/referrals` | GET | Referrals |
| `/api/reports` | GET, PATCH | Reports list + **all** report status actions |
| `/api/reports/[id]` | GET | Report detail (facts) |
| `/api/reports/[id]/audit` | GET | Report detail (audit trail) |
| `/api/scaling` | GET | Scaling Alerts |
| `/api/search-misses` | GET, PATCH | Search Misses |
| `/api/security-events` | GET | Security |
| `/api/settings` | GET, POST | Settings |
| `/api/storage` | GET | Storage + Backup |
| `/api/uploads` | GET, PATCH | Uploads (reopen) |
| `/api/users` | GET, PATCH, POST | Users (role/plan/suspend/promote) |
| `/api/users/[id]/purge` | POST | Users (typed PURGE hard delete) |
| `/api/videos` | GET, PATCH | Videos (remove via collection PATCH) |
| `/api/videos/bulk` | PATCH | Videos (bulk bar) |
| `/api/waitlist` | GET | Waitlist |
| `/api/webhooks` | GET, PATCH | Uploads › Webhooks (retry) |
| `/gate` (app route, not `/api`) | GET | Gate unlock (sets `gn_admin_gate`) |
| `/auth/callback` (app route) | GET | Supabase OAuth round-trip back from main flow |

Non-REST auth flows (server actions in `src/lib/supabase/actions.ts`): `signInAsAdmin`, `issueLoginOtp`, `verifyLoginOtp`, `verifyMfa` (recovery codes supported), `beginMfaSetup`, `confirmMfaSetup`, `disableMfa`, `generateMfaRecoveryCodes`, `signOutAdmin`, `continueAfterPassword`. Admin app has **no** `NEXT_PUBLIC_SITE_URL` (removed drift var) and gates `/admin*` on the main app via `NEXT_PUBLIC_ADMIN_URL` → subdomain redirect.

## Total screens & device notes

**Total user-facing screens: 48** — 3 access (Login, Admin MFA, Gate Unlock) + 45 real panel screens. The 49th `page.tsx` under `(panel)` is the root redirect `/`→`/dashboard` (not a screen). Sidebar items: 34.

Mobile behavior (verified against shell/page CSS):
- **Desktop-first design** — the sidebar is `hidden lg:flex` (≥1024 px); every panel screen shares the layout below that.
- `<1024 px`: fixed hamburger (`left-4 top-3.5`) opens a **256 px overlay drawer** over a `bg-black/60` scrim; closes by scrim tap, ✕, or nav selection. No push/persistent-rail mobile layout. Drawer order identical to the 7 group structure.
- Tables: `DataTable` lives in `overflow-x-auto` with full sheet width ~640 px min ⇒ **horizontal scroll on phones**; `Intent Funnel`’s 10 columns and `Catalog`’s 300 px Product column are the worst offenders; `Reports` list detail page uses `lg:grid-cols-3` collapsing to a single column.
- Modals: **all dialogs are bottom sheets** (Radix), natural fit on touch; note-based destructive confirms (report note modal) is hand-rolled but same overlay behavior.
- Stat strips collapse `grid-cols-2 lg:grid-cols-4` (Legs C2D7: 2/4; Brands/users locations variable up to same), so numbers stay phone-legible.
- Header: h-14 sticky, "Super Admin" chip hidden below 640 px, bell stays reachable; hamburger overlaps content top-left on phones, so screens give content breathing room via `px-4`.
- Verdict — **usable but not optimized**: every console is reachable and action sheets are touch-friendly, but dense tables rely on horizontal scrolling, there is no sticky per-row action affordance on scrollable sheets, and nothing is thumb-reachable beyond the hamburger. Fine-spares for field triage; unusable for production-tailored flows.

## Doc drift notes (docs vs. code — code wins; fix AGENTS.md next pass)

1. ~~**Gate flow mismatch**~~ — RESOLVED 2026-10-28: the code now implements the `AGENTS.md` contract exactly — `POST /gate` + `Authorization: Bearer <ADMIN_ACCESS_KEY>` → 303 `/gate?token=<one-time>` (single-use, UA-bound, 120 s, atomic `kvGetDel` claim) → GET sets the cookie and redirects to `/dashboard`; the key never appears in a URL, and the `/gate/unlock` form posts it as a header.
2. **Deal Slots brand allocations**: the Sheet reads `GET /api/deal-categories/[id]` (fixed 2026-11-01 — the old `/slots` suffix 404'd); its "Release" row button still has no click handler, so releasing a slot from this console is not wired up. Either wire it or remove the control (`src/app/(panel)/deal-categories/page.tsx`).
3. **Legal create Sheet toggles are decorative**: `Required`, `Requires acceptance`, `Notify users on publish` render as checked switches but hidden inputs hard-set `isRequired/requiresAcceptance/requiresNotification=true` and `requiresReacceptance=""` — an operator "turning them off" changes nothing. Same pattern applies only on `/legal` (not CMS).
4. **Intentional empty states**: `/api-keys` (no key store) and `/support` (no ticket store) are static placeholders by design; `/backup`'s "Back up now" is permanently disabled (free-tier manual export). Do not "fix" these into feature parity claims.
5. **Historical-only consoles**: `/waitlist`, `/intent` still render and expose data but their producer flows were removed from the main app (TODO-010/011/012) — nothing new lands in them; the policy in AGENTS.md about not treating admin consoles as live is correct. (`/landing-tests` was deleted outright on 2026-11-01.)
6. **Reports status writes route through the collection**: `/api/reports/[id]` is **GET-only**; every resolve/dismiss/escalate/reopen PATCH (list or detail page) targets `PATCH /api/reports`. Allocator building against a per-ID PATCH will 405 — mirror `/api/moderation` instead.
7. **Feature-flags + settings + maintenance + pricing persist via POST, not PATCH**: misc small route-shape mismatch for anyone generating clients from the map above.

### Low-detail screens (captured at summary level this pass — re-read page before pixel-matching)

`/dashboard` (exact chart labels), `/analytics` (exact axis labels), `/notifications` (compose field set), `/security` (the 19 chip labels + 5 card labels), `/scaling` (sparkline metrics), `/push-health` (tile labels), `/intent` (10 columns unlabeled), `/promotions` (columns verbatim), `/uploads` (column labels verbatim), `/settings` (field list + toggle names), `/pricing` (exact field names), `/maintenance` (window schedule mock details). Every interaction, endpoint, and state machine recorded above is code-verified; only literal label wording on those nine screens should be confirmed before a rebuild assumes character-perfect copy.
