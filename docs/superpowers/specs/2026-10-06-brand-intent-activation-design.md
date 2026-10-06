# SP1 — Brand Intent & Activation — Design Spec

**Date:** 2026-10-06
**Status:** Design approved with five revisions (§5–§9 map to review revisions 3/4/7/11/12) plus required §14 deal-posting gate. Awaiting written-spec review gate; `writing-plans` blocked until approved.
**Program:** Deals brand onboarding decomposed SP1 (this spec) → SP2 (Product↔Deal model + lifecycle) → SP3 (Deals discovery surfaces) → SP4 (Brand Studio + guided first deal).
**Related:** `docs/superpowers/specs/2026-10-02-deals-discovery-design.md` — its non-goal "Self-service brand signup (`/apply-brand`) — separate feature" is exactly what SP1 delivers.

---

## 0. Binding rules (verbatim, non-negotiable)

1. **Selecting Creator or Brand records intent only. It never grants the role. `role='CREATOR'` / `role='BRAND'` changes only through the authorized review flow.**
2. **Diversion rule:** New users: after required onboarding steps, their selected path can continue into the relevant application flow. Existing users: never force or divert them into the path/application flow; they enter through Settings → Your Getnayi Account → Become a Creator / Become a Brand.
3. No invented capability booleans (e.g. `canPostDeals`) unless the existing architecture genuinely requires them; prefer canonical mechanisms (`BrandProfile`, application state, AppSetting — whichever actually models the fact).
4. Pre-existing findings stay tracked as follow-ups (§18) unless required for SP1 security.

## 1. Goals & success criteria

1. No path-screen click ever changes `role` — pinned by test; the only role mutator is the review RPC.
2. New signup can walk path screen → application intro → submit → admin approve → `role='BRAND'`, with Settings rows progressing through every specified state.
3. Admin reviews **both** brand and creator applications in one console — no raw-SQL creator approvals.
4. One server-derived status source (`getAccountPaths` + `GET /api/me/account-paths`) feeds Settings now and the `/deals` header later (SP3).
5. Existing users: no re-onboarding, no behavior change; creator submission in billing untouched.

## 2. Non-goals

- Brand Studio, `BrandProfile` management UI, guided first-deal wizard (SP4).
- `/deals` top-right header entry (SP3 — SP1 only exposes its status source).
- Product↔Deal data model, brand rail, deal detail pages (SP2/SP3).
- Moving creator application submission out of Settings → billing.
- Multi-role schema; eligibility automation (human vetting only); re-onboarding existing users.
- Fixing §18 follow-ups (except the in-scope security fixes listed in §7).

## 3. Decision log

| # | Question | Decision |
|---|---|---|
| D1 | SP1 scope | (B) Brand machinery + shared dual-kind admin review console; creator submission untouched |
| D2 | Approaches | Approach 1: twin tables + shared console (unified `RoleApplication` and shared-lib variants rejected) |
| D3 | Path-screen secondary choice | (B) Record intent; divert **after** required onboarding: brand → `/brand/application` intro, creator → existing billing funnel; Continue as User → `/feed` |
| D4 | Creators applying for brand | (B) Allowed; approval converts `CREATOR→BRAND`, admin-gated, resolved via capability model (§6) |
| D5–D13 | Final set Q2–Q10 (all (A); Q1 = Approach 1 = D2) | Existing users never see path screen · intent drives no behavior in SP1 · application fields = brand name, website, category, contact email, pitch · no withdraw · rejection feedback mandatory + immediate reapply + ≤3 submissions/30 days · notifications in-app + email · approved brand = holding screen until SP4 · admin console = new Applications sidebar section · Settings = own "Your Getnayi Account" section near top |
| D15 | Path screen | Replaces the existing `creator-intent` onboarding step (6 visual / 4 canonical steps preserved) |
| D16 | Status storage | Derived, never stored redundantly (no application row = NOT_STARTED) |
| D17 | Application mechanics | Approach 1 data model: DB-enforced pending uniqueness, service-role-only review RPC, capability-preserving conversion |

## 4. Architecture — data flow

```
NEW USER: signup → /onboarding required steps → path screen (replaces creator-intent)
   ├─ Continue as User  → intent null     → /feed
   ├─ Become a Creator  → intent=CREATOR  → /settings/billing?intent=creator (existing funnel)
   └─ Become a Brand    → intent=BRAND    → /brand/application (intro)
EXISTING USER: Settings → Your Getnayi Account → row action → same application route (never diverted)

/brand/application: intro → form → PENDING → admin review (Applications console)
   approve → status APPROVED + role USER|CREATOR → BRAND (atomic, one RPC) + capability preserved (§6)
   reject  → status REJECTED + mandatory feedback → reapply = new row

Deal self-posting stays closed until profile completion (§14).
```

## 5. Data model — migration `202610060001_brand_application.sql`

**`"BrandApplication"`** (mirrors `CreatorApplication`, `202609220001`):

| column | type / constraint |
|---|---|
| `id` | uuid PK default `gen_random_uuid()` |
| `"userId"` | text NOT NULL REFERENCES `"User"("id")` **ON DELETE CASCADE** (user deletion removes application rows; `AuditLog` keeps the plain-text id) |
| `status` | text NOT NULL default `'PENDING'` CHECK ∈ (`PENDING`,`APPROVED`,`REJECTED`) — brand never enters creator's `REVIEW`; console maps creator `REVIEW` → "In review" |
| payload | `"brandName"` text NOT NULL (3–80), `website`, `category`, `"contactEmail"` text NOT NULL, `pitch` text (≤240) |
| `rejectionReason` | text; CHECK: required non-empty when `status='REJECTED'` |
| `"reviewedById"` | text REFERENCES `"User"("id")` |
| `"reviewedAt"`, `"createdAt"`, `"updatedAt"` | timestamptz default now() |

- **DB-enforced invariant:** partial unique index `"BrandApplication_pending_uniq" ON ("userId") WHERE status = 'PENDING'`. The RPC still validates and maps `unique_violation` to a friendly error; two concurrent submits can physically produce only one pending row.
- **Schema invariant:** `role='BRAND' ⟹ (no application row OR latest = APPROVED)` — submit rejects non-`USER/CREATOR`; review is atomic; §10 derivation defends against violations instead of trusting them.
- **`"User"."onboardingIntent"`** — text NULL CHECK ∈ (`CREATOR`,`BRAND`), last-wins. Funnel/diversion state only; never read as status or privilege.
- **RLS / grants:** default-deny; `SELECT` own row (`auth.uid()::text = "userId"`); **no** table-level INSERT/UPDATE for `authenticated` (writes happen only via SECURITY DEFINER RPCs — stricter than the creator twin, deliberate); service-role for admin reads.
- **Audit:** submit and review write `AuditLog` rows (`BRAND_APPLICATION_SUBMITTED`, `BRAND_APPLICATION_REVIEWED`).
- `BrandProfile` DDL is absent from the repo (pre-repo table); exact columns verified live at planning (§19).

## 6. Capability model — approved Option B

```
hasCreatorCapability(userId) =
    role ∈ {CREATOR, ADMIN}
    OR (role = 'BRAND' AND CreatorApplication.status = 'APPROVED')
```

Identity stays single-valued; capability for converted creators is application-backed. **Authoritative row rule (pinned):** the application branch evaluates `EXISTS (SELECT 1 FROM "CreatorApplication" WHERE "userId" = … AND status = 'APPROVED')` — *any* approved row, never "latest". Approval is a permanent grant mirroring `role='CREATOR'` semantics: a later PENDING/REJECTED row (possible — creator submit dedupes only `PENDING/REVIEW`, and the RPC performs no role check) must never revoke capability. `brandState` (§10) keeps latest-row semantics on purpose; the two rules are deliberately different, each pinned here. Gate edits, each pinned to the role audit:

| file:line | change |
|---|---|
| `src/lib/entitlements.ts:149` `isApprovedCreator` | returns capability (fixes upload route + create-upload + publish at once, and removes the permanent `ACCOUNT_ACTIVATION_PENDING` denial copy) |
| `src/app/(main)/upload/layout.tsx:9` | `isCreatorRole(user.role)` → capability |
| `src/app/(main)/creator/workspace/page.tsx:23` | → capability |
| `src/lib/flow/server.ts:279` | `!isCreatorRole(role)` → capability (the declared-but-dead `FlowRow.applicationStatus` input finally becomes live; §19 verifies the RPC populates it, else `getFlowState` queries the application) |
| `src/app/(main)/settings/SettingsClient.tsx:90` | creator row label/destination → capability |
| `src/app/(main)/settings/billing/page.tsx:162` | `isCreator` prop → capability (also hides the creator form from approved-creator brands — closes the re-apply bug) |
| `supabase/migrations/202609230001…` `save_my_creator_profile` (`:187`) | SQL guard → `v_role='CREATOR' OR (v_role='BRAND' AND approved creator application)` |

**Declared consequences (display/identity side):** converted creators leave the role-keyed Search "Creators" facet and admin Creators list (they appear in Brands once `BrandProfile` exists and remain visible via profile/trending surfaces, which are `CreatorProfile`-row-keyed); legal audience switches to brand documents (creator terms remain in history); **pure/admin-created brands cannot upload video** — upload requires creator capability (today's rule unchanged). Existing test `src/lib/entitlements.test.ts:154` updates (`BRAND+approved → true`).

## 7. RPCs & authorization

- **`submit_brand_application(...)`** — SECURITY DEFINER, granted `authenticated`: enforces **`p_user_id = auth.uid()::text`** (the creator twin's missing check is a pre-existing IDOR — **fixing `submit_creator_application` the same way is in scope**), role must be `USER|CREATOR` (ADMIN/SUSPENDED rejected), rejects duplicate `PENDING` (friendly map of the partial-unique violation), ≤3 submissions per rolling 30 days, inserts `PENDING`, audit row, returns the row.
- **`get_my_brand_application()`** — latest own row (mirrors `get_my_creator_application`).
- **`review_brand_application(p_id, p_decision, p_feedback)`** — **the only role mutator.** `grant execute … TO service_role` only; EXECUTE revoked from public/anon/authenticated (mirrors `202609220001:232-235`); validates `p_admin_user_id` is admin as defense-in-depth, and **the admin API derives that id from the verified session — never from a client payload.** Runs as service_role, so `protect_user_roles` (`202608090001:66`) permits the write. Single transaction: row lock → re-check `PENDING` (second concurrent reviewer gets "already reviewed") → set status (+ `rejectionReason` mandatory on reject) → `UPDATE "User" SET role='BRAND' WHERE id=… AND role IN ('USER','CREATOR')` (0 rows ⇒ raise "applicant no longer eligible") → audit → notification. Reviewing a `SUSPENDED`/`ADMIN` applicant raises.

## 8. Onboarding path screen

Replaces `creator-intent`; step counts unchanged (6 visual / 4 canonical). Copy verbatim: headline **"How will you use Getnayi?"**; three option blocks — **Shop & Discover** ("Find products, videos and deals.") / **Create** ("Share product videos and build your creator profile.") / **For Brands** ("Promote products and publish offers/deals."); primary **Continue as User**; secondary **Become a Creator** / **Become a Brand**; footnote **"You can change this later in Settings."** Option blocks are redundant click-targets bound to their matching button (no dead taps, one accessible action set). Press writes `onboardingIntent` server-side, then diverts per D3 (this is the last step, so diversion fires immediately after required steps complete). Step remains non-blocking — every action completes it. Existing users never reach it (completed-onboarding bounce already in the flow engine). Funnel events: `path_choice` (`user|creator|brand`, no PII).

## 9. `/brand/application` — five states

Static segment safely shadows `/brand/[id]` (same precedent as `/creator/workspace`); planning verifies Next static-over-dynamic precedence in the route tree.

1. **Intro** — what a brand does, moderation promise, what is collected; `Start application`. `role='BRAND'` visitors → approved/active view instead; ADMIN/SUSPENDED see a not-eligible message.
2. **Form** — D5 fields; category options reused from `get_deal_categories`; contact email prefilled; shared TS validation in `src/lib/applications.ts` (client and server agree); rate-cap errors mapped to human messages ("try again after …").
3. **Pending** — status + submitted summary, no withdraw (D5/Q5A), honest review-timing line.
4. **Needs changes** — `rejectionReason` rendered above the prefilled form; resubmit = new row (rate-capped).
5. **Approved (holding)** — confirmation; "Brand profile & Studio arriving next; our team can list deals on your behalf meanwhile." No dead links: no `/brand` studio href ships until SP4.

Funnel event `brand_application_submitted` (no PII), rides existing consent gating.

## 10. Settings "Your Getnayi Account" + status contract

Own section near the top of Settings; rows exactly as specified:

| Row | States | Action |
|---|---|---|
| Personal | Active | — |
| Creator | Not started / Pending review / Needs changes / Active | → `/settings/billing?intent=creator` · `/creator/workspace` |
| Brand | Not started / Pending review / Needs changes / Approved / Active | → `/brand/application` (Active href ships with SP4) |

**Derivation — role alone never determines UI state:**

```
brandState(role, latestBrandApplication, brandProfileComplete):
  role == 'BRAND':
    no application row         → LEGACY/ADMIN-CREATED — never "Application Approved", never a fabricated row
                                  profile complete → "Active — Manage your deals"
                                  else             → "Brand account active — complete your brand profile" (holding)
    application APPROVED       → profile complete → "Active — Manage your deals"
                                  else             → "Approved — Complete your brand profile" (holding)
  role ∈ {USER, CREATOR}:
    latest app none     → "Not started — Become a Brand →"
    latest app PENDING  → "Application submitted" + "Pending review"
    latest app REJECTED → "Application needs changes — Review application →"
  role == 'SUSPENDED'  → rows read "Account suspended", actions disabled
```

The seven specified states are exactly the branches above (normal USER, not started, pending, rejected, approved/holding, admin-created legacy, SP4 active) plus suspended — implemented as a pure function, unit-tested over all eight. `brandProfileComplete` = `BrandProfile` row exists with non-blank `brandName` (same predicate as the §14 gate and the Active state — one mechanism).

**Status source:** `getAccountPaths(userId)` in `src/lib/account-paths.ts` returning `{ intent, role, brandApplication, creatorApplication, brandProfileComplete }`, exposed as `GET /api/me/account-paths` — the single contract Settings consumes now and SP3's `/deals` header reuses later. Intent has no separate editor: the row actions are the "change this later" mechanism.

## 11. Admin Applications console

New **Applications** sidebar section (Q9A): `GET /api/applications?kind=&status=` (service-role fetches both tables, server-merges, joins applicant username/email/role) → detail view (applicant + payload + feedback textarea) → **Approve / Reject** (reject disabled without feedback) dispatching to each kind's review RPC — brand's new, creator's existing (`approve/reject_creator_application`). Pending *creator* applications immediately become reviewable in-app; the raw-SQL approval path dies here. Permission model unchanged: admin proxy gate, service-role confined to `apps/admin` server code.

## 12. Notifications (in-app + email, existing patterns only)

Applicant: **submitted** (confirmation), **approved**, **needs changes** (includes `rejectionReason`) — `Notification` row + email via the existing ZeptoMail path (`dealStatusAlert` precedent). Admin: one in-app "new application" row so the queue does not rot. Emails best-effort — send failure never fails the review.

## 13. Security matrix (SP1 actors)

| Actor | Can | Cannot |
|---|---|---|
| Anon | read public deals (unchanged) | call any application RPC (EXECUTE revoked) |
| User/Creator | set own `onboardingIntent`; submit own application (capped); read own rows | update/withdraw applications; submit for another user (auth.uid pinned); change any role; call review |
| Brand (approved/holding) | view approval state; same as user | self-post deals (§14) until profile complete |
| Brand (profile complete) | self-post deals via `/api/deals/new` (PENDING_REVIEW only) | self-activate, self-review, self-verify, touch moderation |
| Admin (via admin app) | review both kinds, mandatory feedback, audit | have the admin id supplied by the client (session-derived server-side) |

All guards server-side; client checks are never authorization.

## 14. Deal-posting gate (required revision — resolved)

**Conflict:** `/api/deals/new` gates on `role='BRAND'` alone (`route.ts:17`); SP1 approval writes `role='BRAND'` — which would unlock self-serve deal posting the moment approval lands, before Brand Studio (SP4) exists.

**Audit of every deal-creation path:**

1. `POST /api/deals/new` — role-only gate, forces `PENDING_REVIEW`, `DEAL_POST` rate limit (10/hour user+IP), `validateDealInput`. **No UI calls it anywhere in the app** (only e2e).
2. Admin panel deals API (`apps/admin/.../api/deals/*`) — service-role; the creation path for holding brands; unaffected.
3. RLS `Deal_insert_own` / `Deal_update_own` (`202610020001:194-206`) — identity + status + title only. **Repo grants list only `service_role` (`:214`), yet e2e expects 201 (`deals.spec.ts:94`) ⇒ the live DB carries an out-of-repo grant for `authenticated`; RLS is the real boundary — and today it lets any authenticated user insert their own `DRAFT/PENDING_REVIEW` rows via REST, bypassing the route's role check.** (Pre-existing bypass; fixed here because SP1's gate would otherwise be trivially bypassable.)

**Canonical mechanism — `BrandProfile` readiness, no new state:** the gate is *profile complete* = `BrandProfile` row with non-blank `brandName` — the same predicate that already separates *Approved/holding* from *Active* in §10. Rejected alternatives: `canPostDeals` boolean (invented state, forbidden by rule 3 — redundant with profile); AppSetting (a global kill-switch cannot express per-brand readiness); application state (legacy brands have none — would require fabrication).

**The rule:**

- Approved brand, no Studio: may view its approval/holding state; **may NOT self-create/submit deals** — `/api/deals/new` returns 403 `BRAND_PROFILE_INCOMPLETE`; gate = `role==='BRAND' && profileComplete`, **never role alone**.
- Admin remains the only deal creator for self-serve-approved brands until SP4 completes the profile; the admin path (service-role) is untouched.
- **DB layer:** `Deal_insert_own` `with check` and `Deal_update_own` `using` gain `EXISTS (SELECT 1 FROM "BrandProfile" bp WHERE bp."userId" = auth.uid()::text AND btrim(bp."brandName") <> '')` — the rule holds even for direct REST calls.
- **Legacy/admin-created brands — explicit intent:** admin-mediated creation keeps working unchanged; API self-posting becomes profile-gated for *every* brand with no special case and no fabricated application. With 0 `BrandProfile` rows and no self-post UI today, no working behavior is removed. Admin-created brands gain API self-posting only once a profile exists — same canonical rule for all.
- **e2e changes:** existing "BRAND user can post" test seeds a `BrandProfile`; new pins: brand without profile → 403 `BRAND_PROFILE_INCOMPLETE`; direct authenticated REST insert without profile → rejected by RLS.
- SP4's first-deal wizard operates after profile completion — gate unchanged then.

## 15. Edge cases & scenario resolutions

- **Concurrent approve/reject:** row lock + `PENDING` re-check; second reviewer gets "already reviewed".
- **Suspended applicant:** submit rejected; applied-then-suspended ⇒ review raises "applicant no longer eligible"; must be reinstated first.
- **Rate cap:** ≤3 submissions/30 days, server-enforced; message shows the retry date.
- **Rejection → reapply:** immediate, feedback mandatory, new row.
- **Admin-created brand (`role='BRAND'`, no application):** §10 legacy branch; application route shows approved/active view; submit blocked (role not USER/CREATOR).
- **Deleted user:** FK `ON DELETE CASCADE` removes applications.
- **Email failure:** best-effort skip.
- **(1) Creator with active subscription → approved as brand:** `User.plan*` untouched (`tr_user_plan_protect`); capability preserved ⇒ workspace/analytics/billing uninterrupted, renewals continue.
- **(2) Creator with quota remaining:** `UsageCounter`/plan-keyed ⇒ intact.
- **(3) Creator with pending upload:** rows keyed `creatorId=userId`; publish re-checks the gate and passes via capability (role-only would 403 mid-flight — the proof Option B is required).
- **(4) Creator with published videos:** `CreatorProfile`-row and userId-keyed surfaces unchanged; no role branch found in video visibility.
- **(5) Creator cancels subscription then applies for brand:** allowed (role still CREATOR); post-approval flow resolves `CREATOR_SUBSCRIPTION_REQUIRED` — identical to any unsubscribed creator.
- **(6) Suspended creator → brand application:** blocked at submit and at review (above).

## 16. Capability matrix (before → after)

| Capability | Keyed off | USER | CREATOR | BRAND (pure) | CREATOR→BRAND (approved) |
|---|---|---|---|---|---|
| `/upload` + create-upload + publish | capability (AppSetting on) | ✗ | ✓ | ✗ | **✓ preserved** |
| `/creator/workspace` + `CREATOR_*` flow chain | capability → plan → profile | ✗ | ✓ | ✗ | **✓ preserved** |
| `save_my_creator_profile` | capability (SQL edit) | ✗ | ✓ | ✗ | **✓ preserved** |
| Creator Settings row / billing form visibility | capability | ✗ | ✓ | ✗ | **✓ preserved** |
| Analytics (4 routes), monthly quota, billing/plan, media mgmt, `CreatorProfile` + trending/profile surfaces | plan / userId / row | as-plan | ✓ | n/a | **✓ preserved (untouched)** |
| Search "Creators" facet, admin Creators list | role | ✗ | ✓ | ✗ | ✗ revoked — declared, display/identity only |
| Legal audience documents | role | user docs | creator docs | brand docs | switches to brand docs — declared |
| Deal posting, Search "Brands" facet (after profile), admin Brands list | role (+ profile for self-post, §14) | ✗ | ✗ | ✓ | ✓ gained |

## 17. Testing & completion gate

**Unit (RED first):** `brandState` derivation over all 8 states · `src/lib/applications.ts` validation + rate-cap messaging · Settings row mapping · path-screen component (existing `.test.tsx` patterns) · `hasCreatorCapability` predicate (`entitlements.test.ts` update: `BRAND+approved → true`, `BRAND pure → false`).

**e2e — security assertions:**

1. Choose User → role unchanged · 2. Choose Creator → role unchanged · 3. Choose Brand → role unchanged
4. Submit brand application → role unchanged
5. Non-admin review rejected: anon **and** authenticated callers cannot EXECUTE; admin id is session-derived, not client-supplied
6. Admin approve → authorized transition only: one status change, one role write, audit + notification rows
7. Capability pins: approved-creator-turned-brand passes upload route+API+publish, workspace resolves, analytics 200, billing + quota intact; **pure BRAND upload still denied**
8. Suspended applicant: cannot submit, cannot be approved
9. **Duplicate concurrent submission → exactly one PENDING** — via the RPC race (friendly error) **and** two raw service-role INSERTs where the partial unique index itself rejects the second
10. **Duplicate concurrent approval → exactly one valid transition** (second gets already-reviewed; role written exactly once)
11. Cross-user submit rejected (pins the IDOR fix) · reapply-after-reject · 3-per-30-days cap · rejection without feedback refused
12. §10 derivation over all seven named states + suspended · path screen never diverts an onboarding-completed user · §14: brand-without-profile 403 + direct REST insert rejected by RLS

**Full completion gate (AGENTS):** `typecheck` + `lint` + `verify:css` + `verify:illustrations` + `verify:tokens` + unit (root + admin) + admin typecheck/lint + e2e + **`test:visual` with zero baseline updates** (path screen is onboarding step 6; captured baselines show step 1 — if any diff appears, treat it as a finding, never a free `:update`).

## 18. Repo findings — tracked follow-ups (OUT of SP1)

1. Admin "Reinstate" writes `USER`, destroying prior role (`apps/admin/.../(panel)/users/page.tsx:284,374`).
2. `get_brand_dashboard(p_brand_user_id)` granted `authenticated` with no ownership/role check — IDOR-shaped (`202608230002:357-404`).
3. `/creator/setup` route has no role guard (save fails server-side instead) (`creator/setup/page.tsx`).
4. Dead guards `requireAdmin` / `requireRole` in `src/lib/session.ts:85,91` (zero call sites).
5. `Deal` grant drift: repo grants only `service_role` while live DB evidently grants `authenticated` (§14 audit) — SP1 hardens the RLS policies; a full grant reconciliation audit is separate.

**In SP1 (security, required):** `submit_creator_application` IDOR fix · capability-predicate gate edits (§6) · denial-copy fix · §14 RLS hardening.

## 19. Planning-time verification items (facts to confirm; design already decided)

1. Live `Deal` grant rows for `authenticated` (e2e 201 proves an insert path exists; capture exact grants).
2. `BrandProfile` exact column list/DDL (absent from repo; `brandName`/`userId` confirmed in use).
3. Whether `get_my_flow_state` populates `applicationStatus` (dead input at `flow/server.ts:75`) — else `getFlowState` queries `CreatorApplication` directly.
4. Live value of `AppSetting.creator_approval_required` (migration seeds `'true'`; code fails closed on read error, open on missing row).
5. Existing admin session helper for deriving the reviewer id server-side (admin API session module).
