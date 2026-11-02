# Cron Jobs — Plan Limits & Profiles

Vercel cron schedules live in `vercel.json`. **All times are UTC.** The
schedule a plan allows is a deploy-time gate: violate it and the push
never becomes a deployment.

## Limits (verified against Vercel docs, Oct 2026)

| | Max crons / project | Min interval | Timing precision |
|---|---|---|---|
| Hobby | 100 | **once per day** | within the hour (±59 min) |
| Pro / Enterprise | 100 | once per minute | per-minute |

Hobby restrictions: each cron may run **at most once per day**. A
sub-daily expression (`0 */6 * * *`, `*/30 * * * *`) **fails the deploy**.
Named values (`MON`, `JAN`) and restricting day-of-month AND day-of-week
together are also rejected.

## Profiles

**Hobby (current — team is on Hobby since Oct 2026):**

| Job | Schedule | Meaning |
|---|---|---|
| `/api/cron/account-cleanup` | `0 3 * * *` | daily 03:00 |
| `/api/cron/subscription-reminders` | `30 3 * * *` | daily 03:30 |
| `/api/cron/subscription-reconcile` | `0 4 * * *` | daily 04:00 (TEMPORARY — see below) |

**Pro (restore when the team is back on Pro):**

| Job | Schedule |
|---|---|
| `/api/cron/subscription-reconcile` | `0 */6 * * *` (every 6h — catches subscription drift faster) |

The other two jobs are daily on both plans — only `subscription-reconcile`
changes. Restoring Pro = one edit (`vercel.json:9`) + push.

### What `subscription-reconcile` actually sweeps

One job, **no extra schedule** (Hobby allows one invocation/day and
`verify:crons` enforces it), but two independent sweeps in a single run:

1. **Paid periods** — a `User` whose `planRenewsAt` is more than `p_grace`
   (2 days) past and whose `planStatus` is `ACTIVE`/`PAST_DUE` moves to
   `EXPIRED` through `apply_plan_event`, so the `PlanEvent` row explains why
   access ended (it carries the prior status in `meta.previousStatus`).
2. **Elite grants** (added Oct 2026) — an `EliteGrant` whose `validUntil` has
   passed *while the holder is still on `ELITE`* moves to `EXPIRED` and their
   plan returns to `FREE`. This sweep runs **first**, so an Elite row is already
   settled before the paid sweep re-queries and a row can never be processed
   twice.

Sweep 2 is what makes `decide_elite_request` safe to accept any 1–3660-day
duration: nothing has to be charged or cancelled when the window closes, the
grant simply lapses on the next daily run. `reconcile_subscriptions` returns an
additive `eliteExpired` count next to the original `checked`/`expired` keys —
the cron route reads those two with `?? 0`, so the extra key is observability
only and breaks no consumer.

## The Oct 2026 silent-skip incident

When the Pro trial lapsed (~Oct 1 22:57 IST), pushes containing the
6-hourly reconcile schedule stopped producing deployments entirely:
GitHub's webhook answered 200, Vercel created **no deployment record**
(no queued/failed/canceled entry — nothing in the dashboard), on both the
main (`shristadz`) and admin (`shristadz-ti2y`) projects. Commits
`a9a54b2` + `b2b9d0e` sat on GitHub with zero Vercel trace. Diagnosed via
`vercel list` / deployments API (newest build stuck at `5cb7cff`) +
`GET /v2/events` audit log (`plan` + `project-build-machine-updated` at
the exact cutoff minute). Fixed by relaxing reconcile to daily
(`3be1e37`) — the next push built immediately, confirming the mechanism.

## The gate (never miss this again)

`npm run verify:crons` (`scripts/verify-crons.mjs`) checks every schedule
against the plan and fails loudly instead of deploying silently into the
void. It runs in three places:

1. **Pre-commit** (`.githooks/pre-commit`) — blocks the commit when
   `vercel.json` is staged with a violating schedule.
2. **CI** (`.github/workflows/ci.yml`) — same check on every push/PR.
3. **Manually** — `npm run verify:crons` any time.

Plan resolution: `VERCEL_PLAN` env (`hobby` | `pro` | `enterprise`),
defaulting to `hobby` (strictest). Set `VERCEL_PLAN=pro` locally and in
CI **only while the team is really on Pro** — otherwise a Pro-only
schedule fails the gate instead of vanishing into a silent skip.

Rule: **changing any cron schedule, or the team plan, means re-running
`npm run verify:crons` and updating the profiles above.** The file
`vercel.json` always reflects the CURRENT plan — never a future one.
