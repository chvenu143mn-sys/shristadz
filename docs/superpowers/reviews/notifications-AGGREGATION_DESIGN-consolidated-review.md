# Consolidated EGM Review — `docs/notifications/AGGREGATION_DESIGN.md`

**Review mode:** Consolidated
**Date:** 2026-11-14
**Reviewers:** egm-zoom-out, egm-comprehension
**Standard applied:** zoom-out-standard.md
**Status:** REVIEW — short post-implementation note; **one false claim about shipped behavior** (M1) and one undocumented failure mode (M3). No Blockers.

---

## Findings

### 🟡 Majors

**M1. "Capped list" claim is false; implementation is unbounded (zoom-out).**
"What ships" says `data.actors` is a capped list; the migration header comment says "capped at 6". The actual SQL appends every actor to `data.actors` with no length check (`v_actors := v_actors || …`), and the Verified section never exercises a cap. Either implement the cap or fix the doc + comment to say unbounded (or state cap as future work).

**M2. "Open LIKE notification" never defined (comprehension).**
The collapse rule keys off finding "the existing open LIKE notification" — undelivered? unread? not dismissed? What happens if it's read/closed — does the next like open a fresh one (no aggregation)?

**M3. Undocumented failure mode: aggregation errors abort the user's LIKE insert (zoom-out).**
The aggregation block (SELECT/UPDATE/DELETE) runs outside the only `EXCEPTION WHEN OTHERS` guard in `dispatch_push_on_notification` (which covers only `net.http_post`). An aggregation error propagates out of the AFTER INSERT trigger and rolls back the LIKE — the user's like can silently fail. Document (and ideally isolate) this boundary.

**M4. `dispatch_push_on_notification` named but never described (comprehension).**
Postgres function? RPC? How does a like event reach it (trigger/API/worker)? What does the pre-aggregation flow look like?

**M5. Collapse mechanics under-specified (comprehension).**
"Freshly-inserted row is deleted … existing row's `createdAt` refreshes" implies insert→delete→update but no actual mechanism (post-insert delete vs conditional/null update vs upsert), no atomicity/race discussion, no UPDATE spelled out.

**M6. `actorCount` semantics and title template rules unspecified (comprehension).**
Distinct actors vs total likes within window? Repeated likes by same user untested. "X and N others" selection rule for X undefined; test renders "1 others" — singular/plural unhandled.

**M7. Scope ambiguity: push-only vs in-app (comprehension).**
Never states whether aggregation applies only to push or also the in-app feed; the residual in-app UI implies users may see one aggregated row push-side but separate rows in-app — unstated.

**M8. Legacy-row handling mechanism unstated (comprehension).**
"Legacy rows … are handled: the original actor is never lost" — appended? migrated? separate field? When does legacy state exist?

### 🟢 Nits

- **N1.** Context insufficiency: no problem statement (notification noise/fatigue), no pointer to sibling docs (ARCHITECTURE/DATA_MODEL/README) — relies on unstated "GF-04 dedupe (24h window, one open LIKE per (user, video))" (zoom-out).
- **N2.** "within 24h" wording imprecise — it's a sliding window (createdAt refreshed per collapse) (zoom-out).
- **N3.** Title/body wording off: title is "X and N others liked your video", body is just "X and N others" (zoom-out).
- **N4.** "Same pattern, different producers" overclaims: COMMENT/REPLY (threading) and FOLLOW (no videoId) don't share the (user, video) key (zoom-out).
- **N5.** Verified section not reproducible: no test script/SQL/tool harness pointer (comprehension).
- **N6.** Migration filename without path; table never named/schema never defined (comprehension).
- **N7.** Status vs residual inconsistency: "COMMENT/REPLY remain future work" vs residual listing "COMMENT/REPLY/FOLLOW" (comprehension).
- **N8.** 24h window baseline/refresh implicit; single-like case (`actorCount=1`, plain title) unstated (comprehension).

---

## Verdict

**The feature ships, is tested, and the doc is mostly accurate and appropriately high-level.** Fix M1 (false cap claim) before relying on it; M3 (aggregation error aborting LIKE) is the most substantive engineering risk not reflected in the doc; M2/M5/M6 are the reconstruction gaps a fresh reader would hit.
