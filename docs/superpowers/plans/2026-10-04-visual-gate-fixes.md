# Visual Gate Fixes Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Fix all visual-gate audit findings to reach PASS WITH ISSUES or PASS.

**Architecture:** Token-first fixes in main app + admin alignment + state coverage + a11y + copy consistency, verified by completion gate.

**Tech Stack:** Next.js 15, TypeScript, Tailwind, Supabase SSR, Radix Sheet.

**Spec:** Visual gate audit report 2026-10-01 (39 sections, FAIL verdict).

## Global Constraints

- No comments in code unless asked.
- Server components by default; `use client` only when needed.
- Tokens only from `src/design-system/` — no raw hex, no ad hoc utilities.
- Mobile-first, snap-scroll feed.
- No checkout/cart/payments in Phase 1 — external links only.
- Never push secrets; read `docs/security/GITHUB-PUSH-GUIDELINES.md` before git.
- Completion gate: `typecheck` + `lint` + `verify:css` + `verify:illustrations` + `verify:tokens` + `test:visual`.

## Review Focus

- Pinch-zoom re-enable must not break fixed chrome at 200% zoom.
- Maintenance rewrite must preserve CSP nonce + auth cookies + x-gn-rid.
- Sheet confirms must trap focus + Escape + restore trigger.
- Rate-limit UI must surface Retry-After without leaking internals.
- Admin lime theme decision must be explicit, not accidental drift.

---

### Task 1: Critical a11y + error safe-area + banned hex

**Files:**
- Modify: `src/app/layout.tsx:97-104`
- Modify: `src/app/error.tsx:1-29`
- Modify: `src/components/flow/AppBoot.tsx:160`
- Modify: `src/lib/subscription-alerts.ts:141`
- Modify: `src/components/HashtagText.tsx:32`
- Modify: `src/components/ui/CouponCopy.tsx:82,84`
- Modify: `src/design-system/colors.ts:21`

- [ ] Step 1: viewport maximumScale 5 userScalable true, keep cover + themeColor.
- [ ] Step 2: error.tsx padding safe-area parity with not-found.
- [ ] Step 3: Replace #FF6A00 with accentCta, #1D9BF0 with ink, #7EE2A8 with success, remove accentHover dead token.
- [ ] Step 4: typecheck changed files.

### Task 2: Maintenance branded page + middleware rewrite + 429 UI

**Files:**
- Create: `src/app/maintenance/page.tsx`
- Modify: `src/middleware.ts:323-331`
- Modify: `src/components/states/ErrorState.tsx`

- [ ] Step 1: maintenance page uses EmptyState Lucide + Try again + Go home, noindex.
- [ ] Step 2: middleware page requests rewrite to /maintenance when enabled, API keeps JSON 503.
- [ ] Step 3: ErrorState 429 branch with slow-down copy + Retry-After.
- [ ] Step 4: verify no CSP/auth regression.

### Task 3: Form inputs + focus + labels

**Files:**
- Modify: `src/features/ui/ui.css:53,78,87,57`
- Modify: `src/features/upload/UploadNext/parts/ProductFormFields.tsx`, `CaptionSection.tsx`, `SchedulePicker.tsx`
- Modify: `src/features/hashtags/HashtagExploreNext.tsx:291`
- Modify: `src/components/ui/Sheet.tsx:113`

- [ ] Step 1: ui-input/searchbar/textarea 15px to 16px, focus box-shadow ring.
- [ ] Step 2: Add htmlFor/id associations on upload labels.
- [ ] Step 3: Hashtag clear tabIndex 0 + aria-label, Sheet labelledby fix.

### Task 4: Auth back + forgot error + settings back + feedback + billing destructive

**Files:**
- Modify: `src/app/(auth)/forgot-password/page.tsx`, `reset-password/page.tsx`, `signup/parts/SignupPageInner.tsx`, `onboarding/OnboardingClient.tsx`
- Modify: `src/app/(main)/settings/security/SecurityClient.tsx`, `privacy/*`, `notifications/*`, `blocked/*`, `media/*`, `legal/consent/*`
- Modify: `src/app/(main)/settings/feedback/FeedbackClient.tsx`
- Modify: `src/app/(main)/settings/billing/BillingClient.tsx`

- [ ] Step 1: Auth back fallbacks + forgot ?error= display + reset back + signup URL mode + onboarding back.
- [ ] Step 2: Settings subpages useBack(/settings), feedback topbar + success back.
- [ ] Step 3: Billing cancel Confirm destructive variant.

### Task 5: Upload + creator + product + PDP skeleton

**Files:**
- Modify: `src/features/upload/UploadNext/index.tsx`, `PublishFooter.tsx`, `ProductSheet.tsx`
- Modify: `src/app/(main)/product/[id]/loading.tsx`
- Modify: `src/app/(main)/creator/workspace/CreatorWorkspaceClient.tsx`, `creator/setup/*`, `become-creator/page.tsx`
- Modify: `src/app/(main)/creator/[id]/CreatorClient.tsx`, `u/[username]/ProfileClient.tsx`, `saved/page.tsx`, `alerts/AlertsClient.tsx`

- [ ] Step 1: Upload quota guard + offline copy + Discard destructive + Post copy fix + ProductSheet Escape/trap.
- [ ] Step 2: PDP loading detail variant.
- [ ] Step 3: Creator Silver stale name fix, Drafts label fix, become-creator metadata, Posts->Videos, Save/Bookmark unify, alerts confirm.

### Task 6: Admin system alignment

**Files:**
- Modify: `apps/admin/src/app/(panel)/reports/page.tsx`, `reports/[id]/page.tsx`
- Modify: `apps/admin/src/components/admin/StatusBadge.tsx`
- Modify: `apps/admin/src/design-system/*`, `apps/admin/src/components/ui/Badge.tsx`
- Modify: native confirm/alert call sites to Sheet + inline role=alert
- Modify: `apps/admin/src/app/(panel)/layout.tsx`, `settings/page.tsx`, `analytics/page.tsx`

- [ ] Step 1: Reports onto PageHeader/DataTable/StatusBadge/mapped classes, remove blue/slate.
- [ ] Step 2: Verified blue to gray, document lime theme exception.
- [ ] Step 3: Replace native dialogs with Sheet confirms, add suspend/delete confirms.
- [ ] Step 4: Remove/wire dead controls (Search admin, Clear CDN cache, Videos in queue, PriorityBadge, purge UI).

### Task 7: Tokens/docs/shadows/radius + illustrations + responsive polish

**Files:**
- Modify: `tailwind.config.ts`, `src/design-system/*`, `DESIGN_SYSTEM.md`, `DESIGN.md`
- Modify: `src/features/ui/ui.css:153`, `hashtags-explore.css`, `settings.css`, `landing.css:19`
- Modify: `src/app/globals.css:94`, `src/app/opengraph-image.tsx:30`
- Modify: `src/features/feednext/feednext.css:923`

- [ ] Step 1: Map missing Tailwind tokens or remove dead classes, remove accentHover, tokenize skeleton highlight.
- [ ] Step 2: Snap radii to scale, fix landing 1120 to 960, fn-nav-label 9 to 10.
- [ ] Step 3: Consolidate illustrations to Lucide or allowlist, update DESIGN_SYSTEM.md to live truth.
- [ ] Step 4: error safe-area done, toast focusable dismiss, small targets doc, run full gate.
