# On-call & Operations Handbook

> Solo-founder edition. You are the rotation. This page tells you where to look and in what order.

## Daily health check (2 minutes)

1. Open **admin.getnayi.com → Health**: all services operational?
2. **admin → Security**: any red numbers (rate-limit blocks, failed logins) in the last 24h?
3. **admin → Moderation**: queue clear? If not, triage (5 min).
4. Glance at Vercel analytics: any traffic anomaly (spike = possible attack or viral moment; drop = possible outage)?

## Alert sources (current)

| Signal | Where | What it means |
|---|---|---|
| `security_events` rows | admin → Security | Rate-limit blocks, gate failures, failed admin logins, new-device logins |
| `admin_audit_log` | admin → Audit logs | Every admin mutation with before/after |
| `csp_reports` | Supabase table | Browser CSP violations — investigate new directives being blocked |
| `webhook_events.error_message` | Supabase table | Bunny encode problems |
| Vercel Speed Insights | vercel.com → project → Speed Insights | Real-user Core Web Vitals |
| `ALERT_WEBHOOK_URL` (admin env) | your webhook target (Slack/Discord/Telegram) | Pushed alerts on rate-limit blocks + failed admin logins |

**Recommendation:** set `ALERT_WEBHOOK_URL` on the admin Vercel project to a private Slack/Discord channel — that converts the security table into real-time paging.

## Escalation order (when something is wrong)

1. `admin → Health` (which subsystem?)
2. Vendor status pages (supabase.com/status, vercel-status.com, bunny.net status)
3. Vercel function logs (vercel.com → project → Logs → filter by path)
4. `git log` + recent deploys (correlate)
5. Follow `incident-response.md` first-hour checklist

## Weekly (15 minutes, e.g. Sunday evening)

- Review `admin → Analytics` for growth/engagement trends
- Review pending Dependabot PRs, merge safe bumps
- Skim `npm audit` output from the Monday security-audit workflow run
- Check Supabase dashboard → DB size vs plan limit
- Verify backups exist: Supabase → Database → Backups (yesterday's snapshot present?)

## Monthly (30 minutes)

- **Restore drill** (see backup-dr.md) — quarterly is the minimum; monthly until you trust it
- Review `docs/ops/incident-log.md` for patterns
- Rotate any credentials that may have been shared (Bunny API key, Vercel tokens)
- Check admin idle-timeout + gate expiry still feel right (`ADMIN_IDLE_TIMEOUT_SECONDS`)
- Dependency drift review: major version bumps worth planning

## Onboarding a future teammate

When the team grows, this handbook becomes a rotation schedule. Until then: the runbooks in this folder ARE the on-call training. Read `backup-dr.md` and `incident-response.md` before touching production.

## Known operational debts (tracked)

- [ ] Sentry (or equivalent) error monitoring — not yet wired; Vercel logs are the only error source
- [ ] Public status page — currently "tell users via WhatsApp/social", needs a real page
- [ ] Supabase PITR — confirm plan tier; free tier = daily only
- [ ] Restore drill log in backup-dr.md has zero entries — do the first one
