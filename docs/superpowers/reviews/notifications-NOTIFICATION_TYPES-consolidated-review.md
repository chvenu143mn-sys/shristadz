# Consolidated EGM Review — `docs/notifications/NOTIFICATION_TYPES.md`

**Review mode:** Consolidated
**Date:** 2026-11-14
**Reviewers:** egm-zoom-out, egm-comprehension
**Standard applied:** zoom-out-standard.md
**Status:** REVIEW — concise, accurate registry; 2 Majors per lens. No Blockers.

---

## Findings

### 🟡 Majors

**M1. Wrong symbol reference in edge-sender cite (zoom-out, comprehension).**
Line 6 cites `supabase/functions/send-push/types.ts` (`normalizeType`, `TYPE_PREF_MAP`). The file exports `PREFERENCE_KEYS`, `TYPE_PRIORITY`, `normalizeType` — not `TYPE_PREF_MAP` (that name exists only as an import alias in `index.ts`). A developer adding a type will search in vain; the authoritative registry doc actively misleads.

**M2. Redundant registry rows: `BROADCAST` and `SYSTEM` policy-identical (zoom-out).**
Same preference key (`platform_updates`), same TTL (7d), same priority, same push-eligibility. The codebase already has alias machinery (`LEGAL` → `POLICY_UPDATE`, `ALIASES`, fallback); `BROADCAST` even has an identity alias. Either collapse to one canonical type with the other as alias, or explicitly state they're intentionally distinct.

**M3. Storage/delivery pipeline cannot be reconstructed (comprehension).**
Registry files, payload shape, tests are named; but no notification table, no producing RPCs, no trigger/cron/webhook explanation, no send-path description. "Single source of truth" sits oddly next to four files in three apps with no sync mechanism described.

**M4. "Default TTL" column meaningless without a definition (comprehension).**
TTLs (24h–30d) govern what — deliverability, retention, expiry? Who enforces, what happens at expiry, do quiet hours pause the clock? No overrides described.

**M5. Quiet hours referenced but never defined (comprehension).**
Exemption rules + `202611010002_quiet_hours.sql` + `notification_quiet_hours_next_allowed` named, but no definition of quiet hours, configuration, deferral mechanics, wait duration, or user control.

**M6. Preference-key semantics incomplete (comprehension).**
Storage/toggle/consultation unspecified; `—` ambiguous (always-on vs not-controllable vs unlisted); shared keys (security_alerts, platform_updates) imply multi-type toggles never stated; push vs in-app suppression unstated.

**M7. `LEGAL` alias unanchored (comprehension).**
Not in the current-types table but said to alias `POLICY_UPDATE`; where applied, whether producers may still emit it, and whether it inherits TTL/preference/eligibility all unstated.

### 🟢 Nits

- **N1.** Overclaimed "single source of truth" — three more mirrors listed; state honestly as authoritative + drift-tested mirrors (zoom-out).
- **N2.** No maintenance procedure for adding a type (edit SPECS + mirrors + run `edge-mirror.test.ts`) (zoom-out).
- **N3.** Inconsistent "never off" annotation (SUBSCRIPTION annotated, MODERATION/REPORT_UPDATE not) (zoom-out).
- **N4.** "Push-eligible" column constant (all yes) — note it's a coarse kill switch or drop (zoom-out).
- **N5.** `schemaVersion` undefined; deep-link mechanics under-specified (buildNotificationRoute/isSafeInternalRoute) (comprehension).
- **N6.** Delivery lifecycle states absent (delivery-states.test.ts implies a set never defined) (comprehension).
- **N7.** No version/date; cross-refs are bare names without links (comprehension).
- **N8.** Unknown-type fallback tradeoff unacknowledged (silent pass vs loud failure) (comprehension).

---

## Verdict

**Accurate catalog, wrong symbol, and a self-containment gap.** Fix M1 (symbol name) and M2 (consolidate or document) for correctness; the comprehension findings are reference-completeness issues — if this doc is the registry contract, it should at least point to the pipeline/schema docs that define TTL, quiet hours, and preference mechanics (which exist in the same folder).
