# Operations and User-Flow Fixes — Staged Design Specification

**Date:** 2026-11-27  
**Status:** For review; implementation is not authorized by this document alone.

## Goal

Correct the confirmed campaign-authentication, privacy-API error-handling, and maintenance-message defects, while requiring runtime evidence before changing the reported moderation, sign-out, password-recovery, and upload behaviors.

## Context and evidence levels

This work spans independent systems and must not be treated as one undifferentiated implementation. Evidence is categorized as follows:

| Area | Evidence | Classification |
|---|---|---|
| Campaign creation | Production logs recorded `Not authenticated`. `apps/admin/src/app/api/campaigns/route.ts` invokes the RPC with a service-role client; `supabase/migrations/202611020002_campaigns.sql` requires `auth.uid()`. | Runtime-confirmed failure and source-supported cause. |
| Privacy API | `apps/admin/src/app/api/ops/privacy/route.ts` ignores Supabase query errors, allowing failures to resemble empty results. Live SQL showed zero pending deletions and 49 consent records, but the API response was not verified. | Source-confirmed defect; reported runtime symptom unverified. |
| Maintenance message | `apps/admin/src/app/api/maintenance/route.ts` reads and writes the setting; `src/app/maintenance/page.tsx` renders fixed copy rather than the configured `maintenance_message`. | Source-confirmed mismatch. |
| Moderation | `apps/admin/src/lib/permissions.ts` denies self-action and requires `ADMIN_SUPER_USER_IDS` to moderate another admin. A separate path checks database `admin_role === "SUPER_ADMIN"`. | Source-level discrepancy; reported failure unverified. |
| Sign-out | Settings source opens a confirmation sheet from the Sign out action. | Source-confirmed flow; runtime visibility unverified. |
| Password recovery | The callback exchanges the recovery code and redirects exchange failures to `/forgot-password?error=expired`; `RecoveryInterceptor` handles `PASSWORD_RECOVERY`. | Source traced; browser flow unverified. |
| Upload product control | The product sheet and its back/close paths are implemented in `src/features/upload/UploadNext/` and `src/features/upload/upload.css`. | Source traced; reported overlap unverified at runtime. |

## Scope and sequencing

### Stage 0 — Read-only runtime verification

Before changing behavior that has not been reproduced, use a safe test environment and capture evidence for:

1. The privacy API response under an authenticated admin session. Verify that a valid empty queue differs from a failed Supabase query.
2. The moderation failure, including acting-admin permissions and target account role. Do not perform live moderation actions as a diagnostic.
3. Sign-out sheet visibility and cancel/confirm behavior in Chrome/PWA.
4. Password recovery with a valid link and an expired or invalid link, including session state and redirects.
5. Product-control overlap at the affected viewport, including the exact interaction sequence that obscures the ad-product button.

If a reported behavior does not reproduce, record that result and do not change its implementation to match an unverified hypothesis.

### Stage 1 — Confirmed defects

#### Campaign authentication

Keep the admin authorization boundary and satisfy the RPC identity requirement. Prefer invoking the RPC with the verified admin user's session when that session is available and suitable for the existing route. If it is not available, design an explicit, narrowly scoped admin-identity authorization path. Do not remove the RPC authentication requirement or treat service-role access alone as proof that the acting user is authorized.

**Acceptance criteria:**

- An authorized admin can create a campaign.
- A non-admin cannot create a campaign.
- The recorded actor is the verified admin who initiated the request.
- The authorized request no longer fails with `Not authenticated`.

#### Privacy API error handling

Required Supabase query failures must produce a non-success API response rather than a successful empty result. The response must not expose database internals. A healthy empty result remains a successful empty result.

**Acceptance criteria:**

- Tests distinguish query failure from a valid empty result.
- The API and admin UI do not present a query failure as “no pending items.”
- Error responses do not include database internals.

#### Maintenance message

Display the configured `maintenance_message` on the maintenance page. Use the existing fixed copy as the fallback when no configured message is available. Render the value as text; do not interpret it as trusted HTML.

**Acceptance criteria:**

- Configured text appears on the maintenance page.
- Missing configuration uses the fixed fallback.
- Markup-like input is rendered safely as text.

### Stage 2 — Runtime-confirmed follow-ups only

#### Moderation

First determine which permission source is authoritative for moderating another admin and whether the difference between `ADMIN_SUPER_USER_IDS` and database `admin_role` explains the reported failure. Then test permitted and denied cases, preserving self-action restrictions. Do not weaken authorization based only on the source discrepancy.

#### Sign-out

Only if runtime testing reproduces a visibility or action failure, fix that behavior. Verify that cancel leaves the session intact and confirm signs out.

#### Password recovery

If runtime testing fails, isolate whether the cause is callback code exchange, redirect handling, or client-side recovery interception before changing code. Verify both successful recovery and expired/invalid-link handling.

#### Upload product control

Keep the upload product control from persistently covering the ad-product button. The control must appear only after the user clicks Back. Verify the required interaction and visibility behavior at the affected viewport; do not broaden the change beyond that requirement.

## Verification constraints

- Do not weaken authentication or authorization to make a failing path pass.
- Cover privacy API query failures and empty results, plus campaign and moderation authorization boundaries, with tests appropriate to the eventual implementation.
- Any change that can affect rendering requires `npm run test:visual`; do not update baselines unless the redesign is intentional and every changed image has been inspected.
- Follow the repository completion gate for any implementation stage.
- Preserve all pre-existing working-tree changes.
- This specification does not authorize implementation, commits, deployment, or changes to any unverified flow.

## Out of scope

- Changing campaign product behavior beyond correcting authenticated campaign creation.
- Reworking the privacy/deletion data model or treating the observed database counts as proof of API health.
- Broad moderation-permission redesign without runtime evidence and a clarified authorization contract.
- Redesigning the sign-out or password-recovery experience absent a reproduced defect.
- Altering upload behavior beyond the specified Back-only product-control visibility.
- Any unrelated cleanup or refactoring.
