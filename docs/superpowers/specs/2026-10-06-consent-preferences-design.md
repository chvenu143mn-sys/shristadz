# Consent & Preferences Center — design spec (2026-10-06)

One-time preferences dialog + persisted acceptance of every required policy, built on the
existing consent/legal subsystem. Decisions below were answered directly by the product owner
in a single Q&A round; this document is the agreed brief.

## Decisions (answered, not assumed)

| # | Decision |
|---|---|
| D1 | **Hybrid gate** — Terms/Privacy acceptance persisted at signup *and* the dialog refuses to save while a required document is unaccepted (covers Google-OAuth users who never see the checkbox). |
| D2 | **Only real switches** — Analytics + Session replay, plus a locked "Strictly necessary" group with per-item reasons. The 5 dead purposes (marketing email/SMS/push, personalized recs, other) stay hidden everywhere. |
| D3 | **Full loop** — dialog + signup persistence + settings center + Cookie Policy page wiring. Admin views deferred. |
| D4 | **Gate everyone once** — existing signed-in users (zero recorded acceptances today) see the dialog once, then never again. |
| D5 | **Dynamic per role** — the gate = required + published + audience-matched documents from `get_my_legal_status`. No hardcoded document list. |
| D6 | **Card shape** — bottom card on mobile (yields to sheets/bottom nav as today), centered card with backdrop ≥768px. |
| D7 | **Tests + full gates** — unit, component, e2e, then typecheck/lint/verify:*/test:visual/build. |
| D8 | **Commit + push** when green (Vercel deploys). |
| — | Approach: **extend the existing subsystem** (no new tables, no migrations). |

## What exists (reuse, don't rebuild)

- `user_consents` (7-purpose enum) + `grant_consent`/`withdraw_consent` RPCs + `POST /api/legal/consent`.
- `user_agreement_acceptances` (version, source, method, IP; immutable) + `accept_legal_version`
  (idempotent `ON CONFLICT`, audience check, resolves re-acceptance + notifications + AuditLog).
- `GET /api/legal/status` → `get_my_legal_status`: every `requires_acceptance` document with
  `status ∈ {CURRENT, NOT_ACCEPTED, REACCEPTANCE_REQUIRED, NOT_APPLICABLE}` + pending requirements.
- `ConsentProvider` (local mirror, server-truth merge, guest 401 tolerance) + `PolicyUpdateManager`
  (publish events → re-acceptance popup, mounted in `(main)/layout`).

## Gaps this closes

1. Banner had only 2 buttons — no per-purpose choice, no mandatory list, no reasons.
2. **Signup checkbox never persisted** — Terms acceptance is unrecorded for every account (client-only state).
3. First-time acceptance of any document was never collected (only re-acceptance after publish).
4. Cookie Policy toggles were decorative (`getnayi:cookie-preferences` read by nothing) and the page
   listed cookies that don't exist (marketing `ads_prefs`, "advertising partners").
5. Settings showed only purposes that already had rows; no view of accepted policies.

## Components

### 1. `src/features/legal/consent-gate.ts` (new, pure — unit tested)

- `LegalStatusDoc` type (documentId, slug, title, isRequired, requiresAcceptance,
  latestVersionId, latestVersion, status).
- `partitionLegalDocs(docs)` → `{ blocking, optional, accepted }`
  - blocking: `status === "NOT_ACCEPTED" && isRequired && latestVersionId` (published + never accepted)
  - optional: same but `!isRequired` → listed, tick-optional, never blocks save
  - `REACCEPTANCE_REQUIRED` and `NOT_APPLICABLE` are excluded (owned by `PolicyUpdateManager` /
    audience mismatch); `latestVersionId == null` excluded (nothing published → cannot accept).
- `shouldShowPreferences({armed, dismissed, pathname, analyticsEnabled, trackingDecided,
  blockingCount, policyUpdatePending})` — show when armed && !dismissed && !hidden page &&
  !policyUpdatePending && (tracking undecided (only if analytics key present) || blockingCount > 0).
- `canSavePreferences({blockingCount, tickedCount})`.

### 2. `src/features/legal/PreferencesDialog.tsx` (replaces `ConsentBanner.tsx`)

- Same mount point (`ConsentProvider`), same 700ms arm, same hidden-on-auth-pages rules,
  same `.lg-consent` root class + sheet-yield CSS (`body:has(.fn-sheet…)`).
- Fetches `/api/legal/status` once when a session cookie exists (401/guest → no documents).
- Sections:
  - **What we use** — locked *Strictly necessary* group (auth session, Turnstile security,
    resumable upload, load balancing — one line each, why) + **Analytics** switch + **Session
    replay** switch (local draft state, committed on save).
  - **Policies to accept** — blocking list (checkbox + "Read" link per document), optional list
    (tick-optional). Signed-in only.
- Actions: **Accept all** (switches on + tick all + save) · **Save choices** (disabled while any
  blocking document is unticked) · **Only necessary** (switches off + save, same tick rule).
  `×` dismiss available **only when nothing blocking is pending** (undecided tracking → returns next load; that is intentional).
- Save order: `POST /api/legal/accept` per ticked doc (source `POPUP`, method `BUTTON`,
  sequential, abort + error message on failure — nothing is marked saved) → then `setPurpose`
  per switch (persists to `user_consents`, mirrors locally, gates the SDKs).
- Defers entirely while `pendingRequirements > 0` so it never stacks on `PolicyUpdateManager`.

### 3. `src/providers/consent-provider.tsx`

Mount `PreferencesDialog` instead of `ConsentBanner` (file deleted). Context API unchanged.

### 4. `GET /api/legal/status` — add `acceptances[]`

Server-side join of `user_agreement_acceptances` (own rows, RLS) →
`{ documentId, slug, title, version, acceptedAt, source }`, newest first, for the settings history
list. `status` shape untouched → `PolicyUpdateManager` unaffected.

### 5. Settings — `settings/legal/consent/ConsentClient.tsx`

- **Tracking choices**: two fixed switch rows (Analytics, Session replay), seeded from
  `initialConsents` (server truth, independent of the PostHog key), toggle → `POST /api/legal/consent`
  + `syncLocal` + refresh. Dead purposes never rendered (Q3).
- **Required policies**: blocking documents with an Accept button (source `SETTINGS`) — the
  catch-up path for accounts that never accepted.
- **Policies you've accepted**: history from `acceptances[]` (title, version, date, read link).
- Existing footnote kept; `initialConsents` prop kept (server seed).

### 6. Signup — `CreateAccount.tsx` + `src/features/legal/signup-acceptances.ts`

After `result.success` (email path only; Google OAuth is caught by the dialog gate):
fire-and-forget `recordSignupAcceptances()` — `GET /api/legal/status`, then accept
**terms-of-service** + **privacy-policy** (exactly what the checkbox names) with
source `SIGNUP`, method `CHECKBOX`. Never blocks signup; any failure is silent (dialog recovers).

### 7. Cookie Policy page — `CookiesClient.tsx`

- Categories become true: **Essential** (locked; real `sb-*-auth-token` session cookie),
  **Analytics** → `ANALYTICS` purpose, **Session replay** → `OPTIONAL_TRACKING` purpose,
  **Local storage** (informational: `getnayi-consent:*`, PWA/referral keys).
- Switches bound to the live consent store (`useConsent` → `setPurpose`): changes apply instantly
  and persist for signed-in users.
- Removed: marketing category + `ads_prefs`/"advertising partners" rows, fake preference cookies,
  the third-party advertising card, and the decorative Save-to-dead-key button.

## Test plan (D7)

- **Unit** (`vitest`, colocated): `consent-gate.test.ts` (partition, visibility incl. hidden pages /
  no-key / policy-update deferral, save gate), `signup-acceptances.test.ts` (slug filter, 401/error tolerance).
- **Component**: `PreferencesDialog.test.tsx` — renders sections, save disabled until blocking ticked,
  Accept all path calls accept then consent endpoints (mocked `fetch`).
- **e2e**: update `tests/e2e/consent.spec.ts` (settings headings/switches change; dialog replaces the
  2-button banner; banner block still self-skips without `NEXT_PUBLIC_POSTHOG_KEY`).
- **Gates**: `typecheck`, `lint`, `test`, `verify:css`, `verify:tokens`, `verify:illustrations`,
  `test:visual`, e2e consent spec, production `build` in the temp copy (stylesheet change).

## Edge cases

- No PostHog key → tracking section hidden; dialog still appears for blocking documents (signed-in).
- Guest → 401 on status → tracking-only dialog, `×` available (no account → nothing to accept).
- Withdrawal in Settings counts as "decided" → dialog never returns (D4 satisfied by state, not flags).
- Storage wipe (guest) → `unknown` → dialog returns — correct.
- Document never published (`latestVersionId` null) → not shown → dialog can always be completed.
- Rate limits: status 30/min, accept 20/min per IP — dialog fetches once, save retries once.
- Partial failure mid-save → error shown, dialog stays, retry safe (accepts are idempotent).

## Out of scope

- Admin views for consents/acceptances (deferred by D3).
- DB `cookie-tracking-policy` v2.0 draft (still `IN_REVIEW` — legal's, also lacks PostHog).
- Publishing the placeholder legal documents (legal review decides).
- The 5 dead purposes until a real data path exists.

## Ship (D8)

Spec + code + tests + changelog (0.3.4) committed separately from the owner's unrelated WIP in the
working tree, full gate green, then push → Vercel deploys.
