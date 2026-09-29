# Notification & Trust Overhaul — working plan (2026-09-28)

> **Superseded (2026-09-30):** this plan's email provider decision (Resend) is historical.
> Transactional email now runs on **Zoho ZeptoMail** — see AGENTS.md "Email — Zoho ZeptoMail".

Decisions locked with user:
- Priority review queue: BUILD it (promise exists on plan cards, not implemented)
- Email provider: Resend (user signs up; API key handled by user, never in git)
- Expiry reminders: in-app + push DAILY for 7 days; EMAIL only Day 7 / Day 3 / Day 1
- Order: roadmap order below (user skipped reorder request)
- **Finish line (user instruction): after ALL jobs complete → full E2E test pass → LAST: live Resend email sending test**

## Jobs

| # | Job | State |
|---|-----|-------|
| 1 | Push enable popup (PushPrompt + sheet sequencing) | DONE (gates green, awaiting commit instruction) |
| 2 | Subscription lifecycle alerts (payment success, cancelled, expiry D-7..D-1 in-app+push, email D7/D3/D1) | BUILT (email lib, alert helper + 12 tests, webhook/verify emitters, cron 30 3 * * * UTC, SUBSCRIPTION migration applied, send-push v9; gates green; smoke → E2E phase) |
| 3 | Admin repairs: dead reports pages, fake broadcast stats, 5k broadcast limit, test-push button | DONE (admin typecheck+lint green; live-proven broadcast stats) |
| 4 | Two-way alerts: admin inbox/bell + notify affected users on admin actions | DONE (3 new Notification types migration applied; notify helper; reports/videos/bulk/moderation/users/brands/comments wired; AdminBell + /api/inbox; send-push v10; admin gates green) |
| 5 | Priority review lane (moderation queue prioritizes paying creators) | DONE (priority helper; moderation/videos/reports sorted paid-first + Priority badge; admin gates green) |
| 6 | Resend wiring for expiry/transactional emails | lib+env+templates done (Job 2); needs user API key for live send |
| 7 | Creator analytics: workspace analytics tab + date ranges/sources/growth | NEXT |

## Finish sequence
1. All 7 jobs complete
2. Full E2E test pass (auth, upload, feed, billing, notifications, admin flows)
3. LAST: Resend live email send test (send real reminder email to test inbox)

## Standing rules
- Test mode ON before dashboard mutations; show every mutating command
- No `rzp_live_` in chat; no blind deletes
- Never run test:visual:update; all gates green before sign-off (typecheck, lint, verify:css/illustrations/tokens, tests, test:visual)
- No commits without explicit user instruction; no secrets in git
- Keep language simple for user
