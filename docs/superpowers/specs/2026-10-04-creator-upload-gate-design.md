# Creator-Only Upload Gate — Design Spec

**Date:** 2026-10-04
**Status:** Draft (awaiting approval → writing-plans → implementation)
**Scope:** The Create/upload button in the bottom nav unlocks for creators only — plus the matching route and API enforcement so the gate is real, not cosmetic.

**Design Read:** Existing app chrome (nav/route/upload surfaces), Getnayi design system (black canvas, Geist Sans, Lucide only) — this is a gating change, not a visual redesign, so pixel output changes in exactly one snapshot.

---

## 1. Intent

**Outcome:** From now on, only creators can upload. Concretely:

- The **Create button** (mobile `BottomNav` primary item + desktop `SideNav` footer link) renders **only** for `role === "CREATOR"` (and `ADMIN`, via the existing `isCreatorRole()` helper).
- **Everyone else — guests, `USER`, `BRAND`, `SUSPENDED` — does not see the button at all.**
- Hitting `/upload` directly as a non-creator **redirects to `/become-creator`** (the funnel), not a dead end.
- The **upload API rejects non-creators** — hiding a button must not be the only barrier.

**Decisions (locked from the requirement "only creators unlock, not users or any other except creator"):**

1. **Who sees it:** `isCreatorRole(role)` = `CREATOR || ADMIN` (`src/lib/flow/state.ts:314`) — the same canonical check `/creator/workspace` uses. Guests (no session) are excluded too.
2. **Enforcement depth: full gate** — UI hide + route redirect + API flag. Seeding the existing `creator_approval_required` AppSetting makes `gateVideoUpload()` reject non-creators server-side.

**Consequence (intended):** any existing `USER`-role account that uploads today loses upload ability immediately; the path forward is the creator application → admin approval → `role='CREATOR'`.

---

## 2. What exists today (verified)

| Fact | Location |
|---|---|
| Create button rendered unconditionally in **both** navs | `src/components/navigation/BottomNav.tsx:15` (`items`, `primary: true` → `sh-nav-create` in `BottomNav`, `sh-sidenav-create` footer link in `SideNav` line 81) |
| `/upload` only requires a session — any logged-in user reaches it | `src/app/(main)/upload/layout.tsx` → `requireAuth()` |
| `requireAuth()` already returns the user **including `role`** — zero extra queries needed for the route gate | `src/lib/session.ts:16-18` (`CurrentUserWithAuth.role`), `src/lib/routes.ts:13` |
| A real server-side gate exists but is **OFF** (row not seeded = disabled) | `gateVideoUpload()` → `creatorApprovalRequired()` reads AppSetting `creator_approval_required`; flip SQL documented in `supabase/migrations/202609160003_tier2_plan_transitions.sql:129-137` |
| `isApprovedCreator()` is strictly `role === 'CREATOR'` — would lock **admins** out once the flag flips | `src/lib/entitlements.ts:140-149` |
| Client can read `role` from `/api/flow/state`; **AppBoot already fetches it but exposes nothing** | `src/app/api/flow/state/route.ts` |
| Login/logout are **client-side navigations** (no full reload) → fetch-once hooks go stale after auth changes | `LoginForm.tsx:78` (`router.replace` + `router.refresh`), `actions.ts:318-326` (`signOut` → `redirect("/login")`) |
| Session-presence check pattern already exists for nav data | `useUnreadCount.ts:9-14` (`hasSessionCookie()`) |
| "Creator" is granted only by admin approval of a creator application (or admin panel role set) | `approve_creator_application` → `set role = 'CREATOR'` (`202609220001_creator_application.sql:206`); `apps/admin/.../users/route.ts` PATCH |
| Four secondary `/upload` entry points exist | feed empty-state CTA (`FeedStates.tsx:48`), hashtag page (`h/[tag]/page.tsx:170`), PWA `share_target` → `/upload/share`, creator workspace (already creator-only) |

---

## 3. Design — three layers

### Layer 1 — Nav visibility (client)

**New hook: `src/hooks/useFlowRole.ts`** (export from `src/hooks/index.ts`), mirroring the `useUnreadCount` discipline:

```ts
type FlowRole = { role: string | null; loading: boolean };
// loading:true + role:null  → treat as NOT creator (fail-closed)
```

Behavior:
1. **No session cookie** (`hasSessionCookie()`, same regex as `useUnreadCount`) → `{ role: null, loading: false }` immediately, **no network request** (guests never hit the endpoint).
2. **Session cookie present** → one `GET /api/flow/state`, module-level cache + in-flight dedupe (the whole app shares one fetch per session, not one per component instance).
3. **Invalidation = session-cookie presence flip, checked on pathname change.** Login (`router.replace` to an app route) and logout (`redirect("/login")`) both change the pathname *and* flip cookie presence → cache invalidated → refetch → correct role. This catches client-side auth transitions without polling or touching the 6 sign-out sites.
4. **Stale-role edge accepted:** an admin changing a user's role mid-session isn't picked up until the next auth transition or reload. (Button state is cosmetic; Layers 2–3 hold regardless.)
5. **Fail-closed:** while `loading`, the button renders hidden. A creator sees it pop in after ~one round-trip (AppBoot warms the same endpoint at boot, so in practice it's already cached).

**Gating the two renderings in `BottomNav.tsx`:**
- `BottomNav`: skip the `primary` item entirely when `!isCreatorRole(role)` → 5-item nav for non-creators (flex layout reflows; no CSS change needed).
- `SideNav`: hide the `sh-sidenav-create` footer link when `!isCreatorRole(role)`.

**No design-token/CSS changes** — only conditional rendering of existing elements. `isCreatorRole` is imported from `@/lib/flow/state` (pure, server+client safe).

### Layer 2 — Route gate (server)

`src/app/(main)/upload/layout.tsx`:

```ts
const user = await requireAuth();          // guests → /login?redirect=… (unchanged)
if (!isCreatorRole(user.role)) redirect("/become-creator");
```

- Order matters: **auth first, role second** — keeps `tests/e2e/guards.spec.ts` ("guest → /login") green.
- Zero extra queries: `requireAuth()` already returns `role`.
- `/become-creator` is the existing legacy forwarder → `/settings/billing?intent=creator`, the canonical creator funnel.
- **Absorbs all four secondary entry points** (feed CTA, hashtag page, share-target, any stale link): they still render for non-creators but land on the funnel instead of the uploader. Display-gating those two secondary CTAs with the same hook is optional polish, explicitly out of Phase 1.
- **PWA share edge (accepted):** a non-creator sharing into the app loses the prefilled caption (redirect chain ends at `/become-creator`). Rare, and the correct destination for someone who cannot upload.

### Layer 3 — API enforcement (DB flag + helper widening)

1. **Migration `202610040001_creator_upload_gate.sql`** — seed the flag using the exact SQL already documented in `202609160003`:
   ```sql
   insert into public."AppSetting" (id, key, value)
   values (gen_random_uuid()::text, 'creator_approval_required', 'true')
   on conflict (key) do update set value = excluded.value;
   ```
   From then on `gateVideoUpload()` (called by `/api/videos/create-upload`) returns `CREATOR_APPROVAL_REQUIRED` for anyone failing `isApprovedCreator`. Read-error behavior already fails **closed** — correct for "only creators upload".
2. **Widen `isApprovedCreator()`** (`src/lib/entitlements.ts:148`) from `role === "CREATOR"` to `isCreatorRole(role)` (CREATOR + ADMIN), so admins keep working and the definition of "can upload" matches the nav gate exactly. `flow/state.ts` is import-safe server-side.

No changes to quota/plan logic: an approved creator on FREE still gets their monthly `videoLimit` — the flag gates *who*, quota gates *how much*.

---

## 4. Visual baseline impact — exactly one PNG

- Snapshotted routes: `/login`, `/signup`, `/onboarding`, `/forgot-password`, `/offline`, `/login/mfa` — all but `/offline` are in `PersistentChrome.HIDE_ON` (nav hidden).
- `/offline` is **not** under `(main)` → no `SideNav`; only the mobile `BottomNav` renders (`.chrome-bottom` is `display:none` ≥768px).
- → the guest-visible nav on **`visual-offline-1-mobile-win32.png`** loses the Create item (6 → 5). The desktop offline PNG and every other baseline are unaffected.
- This is an **intentional change**: run `npm run test:visual:update` **only for this diff**, inspect the changed PNG (confirm: 5 items, no `+`, spacing intact), and commit baselines **together with the code**. Any *other* changed PNG = regression → fix the code, never update.

---

## 5. Tests

| Test | File | Asserts |
|---|---|---|
| Guest → `/upload` | `tests/e2e/guards.spec.ts` (existing, must stay green) | redirects to `/login` |
| Creator sees Create button | `tests/e2e/upload-gate.spec.ts` (new) | `.sh-nav-create` + `.sh-sidenav-create` visible for promoted creator |
| User does **not** see it | same | both absent for `role=USER` |
| User direct `/upload` | same | lands on `/become-creator` |
| Creator direct `/upload` | same | loads (200, no redirect) |
| API rejects non-creator | `src/lib/entitlements.test.ts` (extend) | flag ON: USER → `CREATOR_APPROVAL_REQUIRED`; CREATOR → quota path; **ADMIN → passes** (post-widening) |
| Migration content | `src/lib/db/migrations.test.ts` (extend) | new file seeds `creator_approval_required` |
| Helper | `tests/e2e/helpers.ts` (extend) | `promoteToCreator()` — service-role `User.update({ role: "CREATOR" })`, mirrors `markOnboarded()` |

**No existing test uploads as a plain user** (verified: `video.spec.ts` only views; `audit-screenshots` screenshots `/upload` as a guest → login redirect, unchanged behavior).

---

## 6. Implementation order (for writing-plans)

1. **Migration** — seed `creator_approval_required=true` + `migrations.test.ts` assertions.
2. **Server gate** — `upload/layout.tsx` role redirect + `isApprovedCreator()` widening + entitlements unit tests.
3. **Hook** — `useFlowRole` (cookie-presence invalidation, module cache) + unit test for the invalidation logic if harness allows.
4. **Nav** — gate `sh-nav-create` (BottomNav) + `sh-sidenav-create` (SideNav) on `isCreatorRole`.
5. **E2E** — `promoteToCreator()` helper + `upload-gate.spec.ts`.
6. **Gate** — full completion run: `typecheck` + `lint` + `verify:css` + `verify:illustrations` + `verify:tokens` + `test:visual` (+ the one reviewed `:update`) + temp-copy `npm run build` + `cd apps/admin && npm run typecheck && npm run lint` (admin untouched, but the gate is the gate).

Each step lands green before the next.

---

## 7. Non-goals

- No BottomNav item **additions** (e.g. a Deals tab) — nav composition is unchanged apart from the gated Create item.
- No display-gating of the secondary `/upload` links (feed empty-state, hashtag page) in Phase 1 — the route gate covers correctness.
- No change to creator application/approval workflow, pricing, or quota tables.
- No brand upload path — brands get deals (see deals spec), not video upload.

---

## 8. Relationship to the deals spec

Independent feature, same delivery: `docs/superpowers/specs/2026-10-02-deals-discovery-design.md` (4 decisions locked 2026-10-04). No file overlaps — deals touches `src/app/api/deals`, `src/features/deals`, admin panel; this gate touches `BottomNav.tsx`, `upload/layout.tsx`, `entitlements.ts`, one migration. Both can ship in one implementation plan or two sequential ones.
