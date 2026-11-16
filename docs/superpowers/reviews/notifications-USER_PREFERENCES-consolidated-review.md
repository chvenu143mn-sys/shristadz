# Consolidated EGM Review — `docs/notifications/USER_PREFERENCES.md`

**Review mode:** Consolidated
**Date:** 2026-11-14
**Reviewers:** egm-zoom-out, egm-comprehension
**Standard applied:** zoom-out-standard.md
**Status:** REVIEW COMPLETE — 3 Majors (zoom-out), 6 Majors + 2 Nits (comprehension). No Blockers.

---

## Findings

### 🟡 Majors

**M1. Symbol drift: `TYPE_PREF_MAP` doesn't exist in the cited file (zoom-out).**
§Model line 7 names `TYPE_PREF_MAP` in `supabase/functions/send-push/types.ts`; that file exports `PREFERENCE_KEYS` (the name exists only as an import alias in `index.ts`). Name the real export or the alias site.

**M2. `marketing_email` is listed as a live toggle but has no consumer (zoom-out).**
Neither `PREFERENCE_KEYS` (send-push) nor `SPECS` (`src/lib/notifications/types.ts`) maps any notification type to it; the only email path (ZeptoMail) is transactional-only. Flipping it changes nothing — the dead-toggle class the types.ts header documents (the `platform_updates` incident). Wire a producer or remove the column from UI/API allowlist + this doc.

**M3. Quiet-hours roadmap item is build-ahead debt (zoom-out).**
"Quiet-hours UI (backend + RPCs done)" — table + `get_my_quiet_hours`/`set_my_quiet_hours` + enforcement RPC already ship with zero UI consumer. Document as unused infrastructure with a decision (wire or remove).

### 🟢 Nits

- **N1.** "Lock-screen preview/privacy toggle" speculative, no problem statement — drop or justify (zoom-out).
- **N2.** `days` "Sun=0..Sat=6" without stating it's an `integer[]` (default `array[0..6]`); `timezone` default `'UTC'` implicit (zoom-out).
- **N3.** Two RPC surfaces (owner-scoped `get_my_notification_preferences`/`set_my_notification_preferences` vs service-side `get_user_notification_preferences`) — doc covers only the former; note the internal-vs-user split (zoom-out).
- **N4.** No objective/audience/owning-spec link ("spec Part 10D" appears only in code comments) (zoom-out).
- **N5.** RLS/owner-scoping asserted, not shown for quiet-hour RPCs; preferences RPCs not even labeled owner-scoped (comprehension).
- **N6.** "Push preview" undefined — what the same toggles' "in-app + push preview" means is unexplained (comprehension).

### 🟡 Majors (comprehension)

- **M4.** Defer/retry mechanics unstated: where `next_attempt_at` lives, who re-reads it, on what schedule, durability across restarts.
- **M5.** `send-push` itself undefined — what triggers it, how types reach it, how the toggle map decides delivery.
- **M6.** Exempt/always-deliver sets ambiguous: three system-critical types (no toggle) vs `SECURITY`/`ACCOUNT_UPDATE` (always quiet-hours-exempt); overlap unstated; `ACCOUNT_UPDATE`'s toggle status unknown.
- **M7.** Toggle schema/contract missing: no column types, defaults (on/off for new users?), or RPC semantics (partial set? full replace? validation of unknown keys); `TYPE_PREF_MAP` cited but full mapping absent.
- **M8.** `timezone` format unspecified (IANA vs offset); `start_minute`/`end_minute` midnight rollover unaddressed; `exempt_types` untyped.
- **M9.** Permission-conflict behavior unstated: toggle on but browser denied (or vice versa); how `permission_state` values are written/transitioned.

---

## Verdict

**Accurate on what exists; wrong on one symbol and one dead toggle.** M2 (`marketing_email`) is the most actionable — it's a live UI toggle with no effect. Ensure the admin/user screens don't surface it, or wire a producer. The quiet-hours debt (M3) deserves an explicit decision. Comprehension adds that the doc is a good index but not self-contained: a naive reader must read `send-push`, `types.ts`, and migration SQL (none linked) to reconstruct the design (M4–M9).
