# Goldfish Annotated Review Report

**Target:** `docs/designs/getnayi-video-commerce.md` (full file)
**Status:** In progress

Findings aggregated from the five EGM review stages (zoom_out, comprehension, critic, intermediate_zoom_out, implementation_readiness), deduplicated by theme. Each item: severity, reviewers, AI suggestion category, and proposed edit.

---

## Blockers

### B1. Schema is a table-name list, not a buildable schema
- **Reviewers:** IR (B1), CB (M3), comprehension (#3,#5,#6)
- **Discrepancy:** Migration `0001_init.sql` names tables/indexes/RPCs but no columns, enums, RLS policy statements, or RPC signatures. Omits `categories`, `push_subscriptions`, `pg_trgm` + search indexes, IST timezone convention, `product_key` definition, report polymorphism, notification/click schemas, materialized counters, sponsorship slot model, audit before/after shape, role enum.
- **AI Suggestion:** PROPOSE FIX
- **Proposed Edit:** Add a new "Required schema contract" subsection to the Detailed Implementation Plan (Phase 0 item 3) enumerating per-table required columns, enum values, RLS policies, RPC signatures, and the locked extras (`categories`, `push_subscriptions`, pg_trgm, IST). This makes the migration spec complete without dictating every column value.

### B2. Scheduled-job subsystem never implemented
- **Reviewers:** IR (B2), CB (M6), critic (#7 area), intermediate zoom (M7)
- **Discrepancy:** Five locked jobs (deal expiry, pre-expiry 24h alerts, link-health HEAD, creator reminders, cleanup/archival + daily aggregates) have zero cron route files, zero `vercel.json` schedules, zero RPCs. Deal lifecycle and retention unbuildable.
- **AI Suggestion:** PROPOSE FIX
- **Proposed Edit:** Add a Phase 5.5 "Cron subsystem": files `src/app/api/cron/deal-expiry/route.ts`, `.../pre-expiry-alerts/route.ts`, `.../link-health/route.ts`, `.../creator-reminders/route.ts`, `.../cleanup-archival/route.ts`, `.../daily-aggregates/route.ts`; `vercel.json` schedules; RPCs `expire_deals`, `notify_pre_expiry`, `check_link_health`, `remind_pending_creators`, `run_retention`, `materialize_daily_aggregates`.

### B3. Upload choreography self-contradictory + HMAC dropped
- **Reviewers:** IR (B3), CB (M1, M2), comprehension (#2)
- **Discrepancy:** Items 11/12 vs data flow 2 disagree who creates `videos` row; FAILED/retry unmapped; "validates 15–60s at upload" physically impossible; webhook uses only IP allowlist, dropping legacy HMAC verification.
- **AI Suggestion:** PROPOSE FIX
- **Proposed Edit:** Rewrite Phase 2 items 11–12: upload session creates the row with `status=uploading` + idempotency key; webhook (HMAC-verified via `BUNNY_STREAM_READ_ONLY_API_KEY`, allowlist as second factor) flips to `pending_review` on encode-done; duration/size enforced from post-transcode metadata; encode-failed → `failed` row state with reason.

### B4. Notifications/web push absent
- **Reviewers:** IR (B4), CB (M11), zoom-out (#4)
- **Discrepancy:** Bell UI exists, but no triggers, `push_subscriptions` storage, VAPID env keys, or send code for the two locked push events.
- **AI Suggestion:** PROPOSE FIX
- **Proposed Edit:** Add Phase 4.5 "Notifications & push": `src/lib/push.ts` (VAPID send), `push_subscriptions` table, triggers on video approval (followers) + pre-expiry alert, in-app notification insert + deep-link targets, unread badge sync.

### B5. `proxy.ts` specified for a Next 15 main app
- **Reviewers:** CB (B1), implementation (N1), style (N2), intermediate zoom (N2)
- **Discrepancy:** Verified: root app is Next 15 (`src/middleware.ts`); `proxy.ts` is the Next 16 admin convention. As written, the main app's gate would be silently ignored.
- **AI Suggestion:** PROPOSE FIX
- **Proposed Edit:** Change repo-tree line 235 to `src/middleware.ts` for the main app; keep `apps/admin/src/proxy.ts` (Next 16). Note: if the main app is bumped to Next 16, the naming flips — decision recorded in the file.

---

## Majors

### M1. Analytics "separate store" topology unresolved
- **Reviewers:** all five stages (design #3, structural M-8, IR M3, CB M4, intermediate M1)
- **AI Suggestion:** PROPOSE FIX
- **Proposed Edit:** Declare the v0.1 choice: **same-Postgres partitioned event tables** (`analytics_events` single append-only table; drop separate `click_events`), 90-day raw retention, daily aggregates materialized by the aggregates cron, batch flush via `/api/events`. Reword "separate from the transactional store" → "separate write path with partitioned event tables (same DB in v0.1)".

### M2. Affiliate program-terms pre-build gate
- **Reviewers:** zoom-out #1, structural M-9, intermediate M4
- **AI Suggestion:** ESCALATE — needs the user to verify contracts. Do not fix.
- **Note:** Must be added to Open Questions as a go/no-go pre-build gate before Phase 2/5. The user must confirm Amazon Associates India / Flipkart Affiliate / Meesho Affiliate permit the `/r/{id}` pass-through redirect.

### M3. Single-admin pre-publish review ceiling
- **Reviewers:** inventive catalyst #2, design #5, structural M-10, intermediate M3
- **AI Suggestion:** ESCALATE — a policy decision (trust-tier vs full review vs capacity constraint). Do not auto-fix.
- **Note:** If trust-tier is rejected, the doc must state the manual review capacity plan explicitly.

### M4. v0.1 is the whole product
- **Reviewers:** zoom-out #4, intermediate M6, implementation M16
- **AI Suggestion:** ESCALATE — product-scope decision (1a/1b cut) requiring author choice.

### M5. Economics sentence contradicts brief baseline
- **Reviewers:** design #1, intermediate M7
- **AI Suggestion:** PROPOSE FIX
- **Proposed Edit:** Replace line 25 "base case roughly breaks even on infrastructure" → "at the base case the model loses ~26% on infrastructure before salaries (≈$43k–86k/yr implied burn at 20–40k DAU); viability appears only at the optimistic end. This is a tracked risk, not an assumed outcome."

### M6. Scale envelope absent
- **Reviewers:** design #2, intermediate M2, implementation M2
- **AI Suggestion:** PROPOSE FIX
- **Proposed Edit:** Add a "Scale envelope (v0.1 constraints)" subsection to Technical Plan: DAU 20–40k → per-endpoint QPS estimates (feed read, `/api/events`, `/r/`, search), hot-video spike factor (10–100×), feed recompute budget (candidate-list build ≤ some budget, recompute cadence), edge-cache TTL + eviction notes — framed as bounds, not build commitments.

### M7. Feed scoring engine underspecified
- **Reviewers:** design #2, implementation M2
- **AI Suggestion:** PROPOSE FIX
- **Proposed Edit:** Add to feed API item: scoring weights (category affinity, follows, recency, diversity penalty), candidate-list cache TTL, recompute trigger (on publish/approval/expiry), storage shape (cached list per active session window).

### M8. Redirect namespace + cache + domain normalization
- **Reviewers:** structural M-5, critic #8, implementation M5, CB M9
- **AI Suggestion:** PROPOSE FIX
- **Proposed Edit:** Route scheme `/r/d/{dealId}` and `/r/v/{videoId}`; validated-target cache (60s TTL + purge on allowlist/rejection changes); domain normalization rules (scheme, subdomain, case, query stripping) at write-time; guest click identity via hashed session id.

### M9. Moderation/report state machine unmodeled
- **Reviewers:** structural M-7, implementation M6, comprehension #6, CB M3
- **AI Suggestion:** PROPOSE FIX
- **Proposed Edit:** Add to schema contract: `reports` polymorphic target (type+id), per-user dedupe key, auto-hidden flag, decision state; RPC `submit_report`, `decide_report`; roles `suspend`/`ban` states; banned-merchant cascade mechanism (hide linked videos/deals).

### M10. Sponsorship fee intake path absent
- **Reviewers:** design #9, intermediate M7, implementation M7
- **AI Suggestion:** ESCALATE — author decides v0.1 manual path (off-platform invoice + transfer, booking record) or defer sponsorship. Suggested default recorded in doc: manual invoicing + bookings record.

### M11. Admin analytics/metrics unowned
- **Reviewers:** implementation M8, CB M3
- **AI Suggestion:** PROPOSE FIX
- **Proposed Edit:** Define metric list + sources (derived from aggregates), durations, CSV export route file (`apps/admin/src/app/api/analytics/export/route.ts`).

### M12. Dependency inventory missing
- **Reviewers:** implementation M9
- **AI Suggestion:** PROPOSE FIX
- **Proposed Edit:** Add package.json dependency list: `@supabase/ssr`, `@supabase/supabase-js`, tus client, hls.js (or native), chart lib, CSV method, vitest/playwright versions, gitleaks, Turnstile lib.

### M13. Seed data / closed-beta launch missing
- **Reviewers:** implementation M10
- **AI Suggestion:** PROPOSE FIX
- **Proposed Edit:** Add Phase 0.5 "Seeding": script to insert merchant allowlist (Meesho/Flipkart/Amazon India), categories, 30–50 deals, invite-list tooling; closed-beta launch gate checklist.

### M14. Test plan not case-level
- **Reviewers:** implementation M11, CB M12
- **AI Suggestion:** PROPOSE FIX
- **Proposed Edit:** Expand item 38 with per-module unit cases + negative paths (FAILED transcode, denied merchant link, duplicate deal, expiry, auto-hide threshold, MFA lockout); visual-baseline bootstrap step (first-run snapshot creation); test-account domain decision (avoid GoTrue `.test` trap — use a real domain or mock OTP).

### M15. Byte-identical types copies without drift gate
- **Reviewers:** CB M8
- **AI Suggestion:** PROPOSE FIX
- **Proposed Edit:** Add `scripts/verify-lib-fork.mjs` equivalent (or single-source type generation step) to the gate suite.

### M16. Env contract gaps
- **Reviewers:** CB M10/M11/M13
- **AI Suggestion:** PROPOSE FIX
- **Proposed Edit:** Add `BUNNY_STORAGE_API_KEY`, `BUNNY_STORAGE_ZONE_ID`, `VAPID_PUBLIC_KEY`, `VAPID_PRIVATE_KEY`, `BUNNY_STREAM_READ_ONLY_API_KEY`; remove or wire `ALERT_WEBHOOK_URL`, `MAINTENANCE_MODE`, `FEEDBACK_EMAIL`, `CORS_ALLOWED_ORIGINS`.

### M17. "Cold storage" assumes nonexistent Bunny tier
- **Reviewers:** CB M13
- **AI Suggestion:** ESCALATE — confirm mechanism with user (export to cheaper object store vs delete-on-schedule). Suggested default: treat "cold" as export-to-object-store or deletion-on-schedule; doc must name the chose mechanism.

### M18. Workspace shape unresolved
- **Reviewers:** CB M14
- **AI Suggestion:** PROPOSE FIX
- **Proposed Edit:** Mirror legacy: two standalone packages, per-app `npm ci`; Vercel Root Directory per project. Record as decision.

### M19. Style gaps (surfaces, card budget, tokens, icons, hide-sponsored)
- **Reviewers:** style (Stage 7 + Stage 9), intermediate N4
- **AI Suggestion:** PROPOSE FIX
- **Proposed Edit:** Add a "Design-language implementation contract" subsection to Phase 1/3: dark/light surface assignment per route; deal-card color budget (gray strike, semantic red badge, gold countdown, neutral heart, single vermillion CTA); sheet/rail overlay treatment (frosted 12% white over video); token names/values (`#E8491D`/`#C93E17`, semantic green/red/gold, charcoal surfaces, spacing/z scales); rail icon color rule; restore "hide sponsored" toggle on hub.

### M20. Comments declared in-scope but undesigned
- **Reviewers:** comprehension #4, structural N-5
- **AI Suggestion:** PROPOSE FIX
- **Proposed Edit:** Add comment surface to Phase 3: `src/features/comments/*`, `src/app/api/comments/route.ts`, permissions (signed-in only), remove-by-creator/admin.

### M21. `video_deal_links` undefined semantics
- **Reviewers:** zoom-out #6, CB M3
- **AI Suggestion:** PROPOSE FIX
- **Proposed Edit:** Define it as the join powering the "More deals" strip (video ↔ related admin deal) or drop it from the schema contract. Choose: keep for More-deals strip.

### M22. Universal market claim uncalibrated
- **Reviewers:** style (Stage 7 #1)
- **AI Suggestion:** PROPOSE FIX
- **Proposed Edit:** Line 21: narrow to named incumbents — "none of the named venues (TikTok Shop, LTK, ShopMy, Slickdeals, Rakuten) offers this combination" — and attribute to the research sources rather than a market fact.

---

## Nits (DECLINE unless cheap)

- **N1** "bunched" → "batched" — PROPOSE FIX (one line).
- **N2** Alternative A mislabel ("Rejected" describing chosen path) — PROPOSE FIX: heading → "Reason for Selection"; body keeps the justification.
- **N3** ASCII diagram alignment — DECLINE (cosmetic).
- **N4** `apply-park-orphans.mjs` in tree but out of scope — PROPOSE FIX: remove from tree or mark optional.
- **N5** "first-frame ≤1.5s" metric without measurement/gate — PROPOSE FIX: mark as internal target + define measurement.
- **N6** SW path either/or — PROPOSE FIX: pick `src/lib/pwa/sw.ts`.
- **N7** Tailwind v4 config style vs `tailwind.config.ts` — PROPOSE FIX: specify `@theme` + token binding.
- **N8** Upload idempotency — PROPOSE FIX (covered in B3 edit).
- **N9** Token values enumerated nowhere — PROPOSE FIX (covered in M19).
- **N10** PWA manifest asset producer step — PROPOSE FIX: add assets step to Phase 1.
- **N11** Platform-boundary checkbox storage shape — PROPOSE FIX: record as a `legal_acceptances` row (new) rather than `user_consents` (purpose-keyed).
- **N12** Notifications "history" undefined — PROPOSE FIX: define as saved/video history on profile.
- **N13** Notification delivery mechanisms unspecified — PROPOSE FIX: email for alerts/digest; in-app for summaries; push for the two locked events.
- **N14** `ALERT_WEBHOOK_URL` orphan — covered in M16.
- **N15** Open Question wording doubled "plan" — PROPOSE FIX.
- **N16** "plus a full refinement pass" filler — PROPOSE FIX: remove.

---

## Summary

- Blockers: 5 (all PROPOSE FIX)
- Majors: 22 (18 PROPOSE FIX, 4 ESCALATE: M2, M3, M4, M10, M17 → 5 ESCALATE)
- Nits: 16 (mostly PROPOSE FIX where one-line; DECLINE for cosmetic)
