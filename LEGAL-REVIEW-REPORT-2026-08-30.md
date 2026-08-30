# Getnayi Legal Framework — Master Review, Rewrite & Publication Audit
**Date:** 2026-08-30 | **Status:** Phase 1–17 complete. Phase 19 publication gate: NOT PASSED.

## Summary

All 12 legal documents have been rewritten from 44-character placeholders into full drafts (v2.0, status IN_REVIEW in the legal CMS — never auto-published), grounded in:
- **Verified product facts** — every clause matches the actual codebase (no invented practices)
- **Current Indian law as of Aug 2026** — researched from primary sources (India Code gazette texts, MeitY notifications)

## Phase 20 — Final Report Table

| Document | Prev | Now | Legal Risk | Product Mismatch (old) | Missing Provisions (now closed) | Status |
|---|---|---|---|---|---|---|
| terms-of-service | 222-char placeholder, ARCHIVED | v2.0 IN_REVIEW, 10.7k chars | LOW-MED | No eligibility/termination/liability at all | Age 18+, master-agreement structure, responsibility allocation (not seller), liability cap w/ CPA carve-out, governing law, definitions | READY FOR LAWYER REVIEW |
| privacy-policy | 80-char placeholder | v2.0 IN_REVIEW, 8.3k chars | MED (DPDP core obligations bite May 2027) | Nothing real | Full data inventory (verified flows), DPDP rights incl. nomination, breach playbook (R7 72h), retention floors (1-yr logs), processors, cross-border | READY FOR LAWYER REVIEW |
| cookie-tracking-policy | 44-char placeholder | v2.0 IN_REVIEW | LOW | (static page had FICTIONAL cookie table) | Real cookie/storage inventory, no-ad-pixels statement, controls | READY FOR LAWYER REVIEW |
| community-guidelines | 44-char placeholder | v2.0 IN_REVIEW | LOW | Nothing real | Full prohibited list, SGI/deepfake rules (2026 amendments), enforcement ladder matching actual admin powers, discretion clause | READY FOR LAWYER REVIEW |
| content-copyright-policy | 44-char placeholder | v2.0 IN_REVIEW | LOW | Nothing real | Warranties, report/counter-notice flow, repeat infringer, IT Act lawful requests | READY FOR LAWYER REVIEW |
| commercial-content-policy | 44-char placeholder | v2.0 IN_REVIEW | MED (ASCI/2022 Guidelines apply now) | Nothing real | Mandatory disclosure via actual tool, prohibited claims, AI-endorsement ban, ASCI/CCPA alignment | READY FOR LAWYER REVIEW |
| creator-terms | 44-char placeholder | v2.0 IN_REVIEW | LOW | Nothing real | Real upload pipeline terms, NO fake monetization promises, taxes, indemnity | READY FOR LAWYER REVIEW |
| influencer-terms | 44-char placeholder | v2.0 IN_REVIEW | LOW | Nothing real | Brand-contract separation (no payment processing), disclosure, moral rights, survival | READY FOR LAWYER REVIEW |
| brand-seller-agreement | 44-char placeholder | v2.0 IN_REVIEW | MED (strongest counterparty risk) | Nothing real | Authority reps, verification, explicit responsibility split (product legality/fulfilment/refunds/GST on brand), E-Comm Rules 2020 duties, indemnity, 12-mo fee cap, survival | READY FOR LAWYER REVIEW |
| product-listing-commerce-policy | 44-char placeholder | v2.0 IN_REVIEW | MED | Nothing real | Prohibited/restricted lists, approved-store https rules, counterfeits, emergency removal, updatable categories | READY FOR LAWYER REVIEW |
| subscription-refund-policy | 93-char placeholder | v2.0 IN_REVIEW | LOW | Draft said "no paid services" (true) | Honest Phase-1 state + future framework commitment | READY FOR LAWYER REVIEW |
| grievance-policy | 44-char placeholder | v2.0 IN_REVIEW | HIGH (statutory timelines; FCU-adjacent rules live NOW) | Nothing real | Channels, categories incl. external-store carve-out, 2h/24h ack + 7-day resolve (2026 timelines), 90-day DPDP publication, escalation to DPBI | READY — BLOCKED ON FOUNDER DECISIONS |

## High-Risk Issues
1. **Grievance officer name + postal address are empty** — IT Rules (as amended 2026) require published grievance contact; publishing without them fails the statutory test. FOUNDER DECISION REQUIRED.
2. **DPDP core obligations commence ~May 2027** (18 months from 14 Nov 2025 notification). Privacy Policy is drafted to comply, but operational controls (breach drill, data-principal request process at privacy@, consent-manager readiness, DPO contact publication) must be built before then. Calendar reminder recommended.
3. **Legal entity name + jurisdiction** in ToS/Brand Agreement are placeholders ( HYDERABAD, TELANGANA assumed). FOUNDER DECISION REQUIRED.
4. **Existing STATIC legal pages contradict these drafts** (claim 30-day account deletion, DMCA operation, fictional cookie table, "delete from Settings"). They remain live until the DB documents are published. Recommended: replace static pages with links to /legal/[slug] after publication, or fix their copy now.

## Medium-Risk Issues
- Account deletion feature doesn't exist; drafts promise email-request deletion within 30 days (manual + feasible solo) — acceptable, but build the support workflow.
- Settings→Report page is a dead-end UI (never calls API) — users may believe complaints are filed. Fix product or add pointer to in-app report.
- No age gate in product; drafts say 18+ and "deactivate accounts we find belonging to minors" — matches product reality; lawyer may advise a signup DOB checkbox (cheap to add later).
- Quarterly user notices (IT Rules 2026 Rule 3(1)(c)) — can be delivered via existing broadcast notification system; needs a scheduled task + content.

## Low-Risk / Deferred
- SDF designation unlikely (small platform) but monitor thresholds.
- Consent Manager provisions commence Nov 2026 — not applicable to Getnayi (we don't offer consent-manager services).
- Third Schedule 3-year erasure classes only apply to ≥2-crore-user platforms — N/A now.

## Required Founder Decisions (before APPROVED_FOR_PUBLICATION)
1. Legal entity name (company/LLP name as registered).
2. Jurisdiction city (Hyderabad assumed — confirm).
3. Grievance Officer: name + postal address (IT Rules requirement).
4. Whether to also publish an 18+ DOB checkbox at signup (recommended, trivial).
5. Confirm email routing exists for support@/privacy@/copyright@/legal@/business@getnayi.com (all are referenced in live static pages already).

## Lawyer-Review Items (for the advocate)
- Liability cap enforceability vs. CPA 2019 (draft carves out non-excludable liability).
- ToS licence breadth (worldwide royalty-free — standard but confirm).
- Brand Agreement indemnity scope; data-protection allocation as independent fiduciaries.
- DPDP nomination mechanism via email (no product feature) — confirm acceptable.
- Governing-law clause for foreign users (draft is India-only; fine for Phase 1).

## Publication-Ready Items
NONE — per the engagement instructions, nothing is marked APPROVED or PUBLISHED. All 12 sit at IN_REVIEW, content-frozen pending legal review + founder decisions. The admin legal-pending panel (apps/admin) can move them through APPROVED → PUBLISHED when the founder signs off.

## Product-Fact Sources
Every factual claim traces to the codebase (see research notes) or primary law (India Code DPDP Rules 2025 gazette text, IT Amendment Rules 2026 notification via MeitY/MediaNama, Bombay HC FCU judgment coverage). No practice is promised that the product does not do; no law is cited that does not apply.

## Location of Drafts
- Repo: `legal-drafts-v2/` (12 .txt files, plain-text matching the /legal/[slug] renderer which splits on blank lines into paragraphs)
- DB: `legal_document_versions` v2.0 IN_REVIEW rows (created_by = founder admin), v1.0 placeholders preserved as history

## DISCLAIMER
These are sophisticated legal drafts, NOT a substitute for review by an Indian advocate qualified in technology, privacy, consumer/e-commerce and commercial contracts. Not lawyer-certified, court-proof, or guaranteed enforceable. Publication must remain with Getnayi's authorised representative after legal review.
