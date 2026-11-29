# Incident Log

> Blameless postmortems. Newest first. Never record an incident until one has actually happened.

| Date | Sev | Summary | Root cause | Fix | Prevention |
|---|---|---|---|---|---|
| — | — | No incident recorded yet | — | — | — |

## Postmortem template (fill only from a real incident)

Copy this block into a new file under `docs/ops/incidents/` named `YYYY-MM-DD-short-title.md`, then add a link in the table above. Replace every `Unknown until incident` value with evidence gathered during the incident; if a value cannot be established, write `Not established` and say why. Do not invent a root cause, timeline, status-page post or customer impact.

```markdown
# Incident: <short title> (<date>)

- Status: Draft — evidence review pending
- Severity: Unknown until incident
- Started at (UTC): Unknown until incident
- Detected at (UTC): Unknown until incident
- Resolved at (UTC): Unknown until incident
- Duration: Unknown until incident
- Incident commander / owner: Unknown until incident

## What happened

Unknown until incident.

## Impact

Unknown until incident. State which users/features were affected, how many, and for how long — from logs/metrics, not estimates presented as facts.

## Detection and response timeline (UTC)

| Time | Event | Evidence |
|---|---|---|
| — | — | Unknown until incident |

## Root cause

Unknown until incident. Distinguish the triggering event from contributing factors; cite log IDs / request IDs (`x-gn-rid`) where available.

## What fixed it

Unknown until incident. Name the actual change or recovery action, with the deployment/rollback identifier.

## What prevented full impact

Unknown until incident. Record controls that genuinely worked (or explicitly say none).

## Follow-ups

| Action | Owner | Due date | Status |
|---|---|---|---|
| — | — | — | Not started |

## Evidence

- Vercel deployment / rollback: Unknown until incident
- Relevant `security_events` / `admin_audit_log` rows: Unknown until incident
- Screenshots / status-page posts: Unknown until incident
- Restore drill evidence (if data was restored): link to `../restore-drill-evidence.json` only if a real drill ran; otherwise `Not applicable`
```

