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
| `ALERT_ROUTING_ENABLED=1` + `ALERT_WEBHOOK_URL` / `ALERT_PHONE_WEBHOOK_URL` | configured webhook targets | Vendor-neutral JSON alert routing; phone target receives `critical` only |
| `ERROR_REPORTING_ENABLED=1` + `ALERT_ROUTING_ENABLED=1` + `ERROR_REPORTING_WEBHOOK_URL` | configured error sink | `POST /api/errors` reports with `x-gn-rid` request correlation; alert routing must also be enabled |
| `GET /api/status` | public JSON | External status-page poll target: `operational` / `degraded` |

**Recommendation:** set `ALERT_WEBHOOK_URL` on the admin Vercel project to a private Slack/Discord channel — that converts the security table into real-time paging. For true 2 AM coverage, also set `ALERT_ROUTING_ENABLED=1` and a phone-capable webhook URL; the app sends generic JSON and does not choose a vendor.

## Escalation order (when something is wrong)

1. `GET /api/health/live` (process up?) then `GET /api/health/ready` (dependencies up?) — use the ready route as the external uptime target.
2. `admin → Health` (which subsystem?)
3. Vendor status pages (supabase.com/status, vercel-status.com, bunny.net status)
4. Vercel function logs (vercel.com → project → Logs → filter by path)
5. `git log` + recent deploys (correlate)
6. Follow `incident-response.md` first-hour checklist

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

## Operational setup status

- [x] Vendor-neutral error bridge: `POST /api/errors` + `x-gn-rid` (enable with `ERROR_REPORTING_ENABLED=1`)
- [x] Public status feed: `GET /api/status` for an external status page to poll
- [x] Health split: `GET /api/health/live` and `GET /api/health/ready`
- [x] Env-only kill-switch registry: `FEATURE_FLAGS` parses into `isFeatureEnabled()` (`src/lib/feature-flags.ts`). There is no admin UI. **Nothing reads it yet** — the flags are declared but not wired into the feed or upload code, so setting one changes no behaviour. Do not use it as a live kill switch; to disable a feature today, ship code or use `MAINTENANCE_MODE`.
- [ ] Choose and configure an external error vendor target
- [ ] Choose and configure an external status-page vendor that polls `/api/status`
- [ ] Confirm Supabase PITR plan tier; free tier = daily only
- [ ] Run the first real restore drill and record evidence (backup-dr.md has no successful drill)
- [x] Ops docs truth guard: `npm run verify:ops` (stale health/feature-flag references fail)
