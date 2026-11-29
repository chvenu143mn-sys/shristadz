# Incident Response Runbook

> Owner: platform admin · Severity ladder + first-hour checklist for any production incident.

## Severity ladder

| Sev | Definition | Examples | Response |
|---|---|---|---|
| **S1** | App down or data at risk | Login broken for everyone, DB unreachable, active data exfiltration, defaced content live | Drop everything. Status page within 15 min. |
| **S2** | Core feature degraded | Feed not loading new videos, uploads failing, video playback broken, admin panel inaccessible | Respond within 1 hour. Status page within 1 hour. |
| **S3** | Non-critical degraded | Notifications delayed, search misses, analytics stale | Same day. No status page needed. |
| **S4** | Cosmetic / single-user | One report, one broken thumbnail, typo | Backlog. |

## First-hour checklist (S1/S2)

1. **Confirm scope**: is it all users or a segment? Check `GET /api/health/live` (process up), `GET /api/health/ready` (DB readiness), the admin panel → Health, and Vercel/analytics.
2. **Check vendor status pages first** — Supabase, Vercel, Bunny, Upstash. Most "our outage" is "their outage".
3. **Recent changes?** `git log --oneline -10` + Vercel deployments. If a deploy correlates: **rollback first, debug after** (Vercel → Deployments → Promote last good).
4. **Maintenance mode** if users are seeing broken state: set `MAINTENANCE_MODE=true` on the main app env and redeploy (proxy forces a 503).
5. **Publish the status**: set `MAINTENANCE_MODE=true` where appropriate, then post a one-liner to whatever external status page polls it: what's broken, that you know, next update time. Do not use `GET /api/status` during maintenance: the middleware returns 503 for every `/api/` request, including `/api/status`. Outside maintenance, `GET /api/status` reports `operational` or `degraded`.
6. **Capture evidence**: screenshots of errors, request IDs, timestamps, `security_events` rows. You will forget.

## Scenario playbooks

### Bunny webhook flood / encode failures spike
- Symptom: many `webhook_events` rows with `error_message`, videos stuck in "Processing".
- Check: Bunny Stream dashboard → the library's encode queue; Bunny status page.
- The webhook is HMAC-verified and idempotent (fingerprint dedupe) — floods are safe. A flood usually means Bunny is retrying because we returned 5xx: check Vercel function logs for `/api/webhooks/bunny`.

### Spam / abuse wave
- Symptom: spam comments, junk uploads, report queue filling.
- Actions (admin panel): Moderation queue → Remove videos; Comments → soft-delete; Users → suspend repeat offenders.
- Bulk: the shadowban + cooldown heuristics in `src/lib/moderation.ts` kick in automatically after 2 spam events/hour.
- If a single account is flooding reports: report rate limits already cap per-user/per-IP.

### Admin account compromise suspected
1. Rotate `ADMIN_ACCESS_KEY` immediately (invalidates ALL gate cookies + MFA cookies — everyone re-unlocks via the `/gate/unlock` form or `POST /gate` with an `Authorization: Bearer` header).
2. Suspend the affected admin (Users page → role change, or direct SQL: `update "User" set role='SUSPENDED' where id='...'`).
3. Review `admin_audit_log` for that admin's actions in the last 72h; reverse any malicious changes.
4. Rotate Supabase service-role key if compromise depth is unknown.

### Data exposure (PII leaked via bug or report)
1. Fix the exposure path FIRST (RLS policy, endpoint guard, etc.).
2. Assess scope: which users, what data, how long exposed (logs + audit trail).
3. If EU/IN users affected and it's a breach under DPDP/GDPR: document everything — you may have a 72-hour notification obligation.
4. Notify affected users honestly if the data was sensitive.

### Delete request gone wrong / accidental mass deletion
1. STOP making changes — do not redeploy or re-run anything.
2. Restores come from Supabase backups (see backup-dr.md) — contact Supabase support with the exact timeframe.
3. Point-in-time recovery (if on Pro plan) can rewind to a specific minute.

## Communication templates

**Status page (S1):**
> We are aware of an issue affecting [feature]. Investigation started [time]. Next update by [time +30min].

**Status page (resolved):**
> The issue affecting [feature] was resolved at [time]. Root cause: [one line]. We're sorry for the disruption.

## Post-incident (within 48h)

Write a 5-line postmortem in `docs/ops/incident-log.md`: what happened, impact, root cause, what fixed it, what prevents recurrence. Blameless — systems fail, that's why this doc exists.
