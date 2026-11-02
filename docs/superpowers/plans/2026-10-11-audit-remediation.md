# Remediation plan — 6-axis audit 2026-10-11

**Branch:** `remediation/audit-2026-10-11` (base `3f28749`)
**Source:** `docs/audits/2026-10-11-codebase-audit.md` (175 findings)

## Global constraints (binding on every task)

1. **Gate after every batch, all six:** `npm run typecheck` + `npm run lint` + `npm run verify:css` + `npm run verify:illustrations` + `npm run verify:tokens` + `npm run test:visual`.
   `test:visual` MUST pass with **ZERO** snapshot updates. This is not an intentional redesign. If it fails, fix the code — never update baselines.
2. **Never run `npm run build` in this worktree.** AGENTS.md: OneDrive `.next` corruption (EINVAL). Build only in `C:\Users\venug\AppData\Local\Temp\opencode\buildcheck`.
3. **Never apply a Supabase migration without explicit approval.** Applying schema/RLS changes to the live DB is a security-sensitive action. Migration files may be authored; `apply_migration` / SQL-editor execution requires a stop-and-ask.
4. **Do not apply** `202610080007_video_productlink_rls.sql` or `202610100001_security_rls_video_insert.sql`. Both are banner-marked SUPERSEDED and applying them *weakens* live RLS.
5. **RLS findings must be verified against the live database**, not the migration corpus. Proven: the corpus shows no RLS on `Video`, but live `relrowsecurity = true` with a stricter policy set.
6. No new raw hex, no new uppercase labels, no new ad-hoc breakpoints (768/1024 only), no inline colour literals. Design tokens only (`src/design-system/`).
7. No new dependencies. No comments unless they carry non-obvious intent.
8. Never touch `pnpm-lock`/`package-lock` unless the task is explicitly about a dependency.

## Parallelism ruling

Superpowers SDD says "never dispatch multiple implementation subagents in parallel (conflicts)". The human partner explicitly directed maximum agent parallelism. **Ruling:** parallelise only across agents whose file sets are provably disjoint; batch is the unit of dispatch; the gate runs on the merged batch. Where two findings touch one file, they go to one agent. Cost if wrong: a merge conflict inside a batch, caught by the gate before it lands.

## Batch plan

| Batch | Scope | Findings | Gate |
|---|---|---|---|
| 0 | Setup: commit dirty tree, branch, live-DB verification | — | done |
| 1 | Security high: MFA secret + limiter, markdown cache, admin focus ring | 4 | full |
| 2 | RLS/privilege fixes — **author only, apply needs approval** | 2 | full |
| 3 | Bugs: high severity (double-POST, webhook dup, 500 on feed, null deref, XFF, JSON.parse, toISOString) | 7 | full |
| 4 | Perf: high severity (sequential RPCs, poster preload, tldts bundle, CSS import leak, raw imgs) | 5 | full |
| 5 | a11y/design high (focus/dialog/aria/contrast) | 11 | full |
| 6 | Debt high + todos high (dead code, placeholder content, fabricated testimonials) | 6 | full |
| 7 | Bugs + perf medium | ~31 | full |
| 8 | a11y/design medium | 20 | full |
| 9 | Security + debt medium | 19 | full |
| 10 | Todos medium | 6 | full |
| 11 | Low + info (judgment call each — many are deliberate) | ~71 | full |

Batches 7–11 are grouped by axis to keep one agent per coherent surface. Low/info batch is where most "findings" turn out to be acceptable-as-is; each needs a ruling.

## Stop conditions

Stop and ask (do not rule) on: any live-DB mutation, any destructive git operation, any `test:visual` baseline update, any finding whose fix requires removing a locked design rule, and any gate failure I cannot attribute to an in-batch change.
