# Getnayi — Dependency & Stack Security Audit

**Date:** 2026-11-03
**Mode:** Guidance (stack inventory + evidence), no live probing of production
**Evidence sources:** live `npm audit` against GitHub Advisory DB (run 2026-11-03), `package.json`/lockfiles, resolved `node_modules`, source trace of reachability, existing `docs/security/**` and test suites.

---

## 1. Verdict

- **PHP: not applicable.** Zero `.php` files, no PHP runtime, no Apache/nginx config anywhere in the repo. The PHP CVE news cycle does not touch this stack.
- **Next.js: real but bounded.** Both Next projects sit 1–2 patch releases behind the versions that received the October 2026 fixes.
- **App-level security is genuinely strong** — nonce CSP, service-role-locked RPCs with tests enforcing it, RLS on 42 tables, TOTP MFA, three-tier IP-trust rate limiting, secret-scan pre-commit hook + gitleaks CI.
- **The alarming `npm audit` counts are dominated by dev/build tooling**, not shipped runtime code.

---

## 2. Stack inventory (evidence-backed)

| Layer | Version | Source |
|---|---|---|
| Main web | Next.js **15.5.26**, React 19.2.8 | `package-lock.json` |
| Admin web | Next.js **16.4.0**, React 19.3.1 | `apps/admin/package-lock.json` |
| Mobile | Expo **56.0.24** / RN **0.85.3** / Firebase FCM 22.4.0 | `apps/mobile/package.json` |
| Backend | Supabase Postgres + Auth — 202 migrations, RLS on 42 tables | `supabase/migrations/` |
| Video / CDN | Bunny Stream + Bunny Optimizer pull zones | `next.config.js`, AGENTS.md |
| Hosting | Vercel (2 projects: `shristadz`, `shristadz-ti2y`) | AGENTS.md |
| Payments / Email / Analytics | Razorpay · Zoho ZeptoMail · PostHog + Microsoft Clarity (consent-gated) | `src/lib/`, AGENTS.md |
| Languages | TypeScript only in app code; Go only in vendored `Pentest-Swarm-AI/` | repo scan |

**No PHP. No Python / Go / Ruby / JVM application code.** Only skill helper scripts (`contrast-check.py`) and the vendored pentest tool.

---

## 3. npm audit raw numbers (live, 2026-11-03)

| Project | Critical | High | Moderate | Low | Total |
|---|---|---|---|---|---|
| Main (root) | 6 | 10 | 24 | 1 | 41 |
| Admin | 1 | 4 | 16 | 0 | 21 |
| Mobile | 2 | 8 | 10 | 2 | 22 |

Raw counts overstate risk. Almost all criticals are dev-only.

---

## 4. Reachability triage

### 4a. RUNTIME dependencies (can reach users / servers)

| Package | Version | Where | Advisory | Real exposure |
|---|---|---|---|---|
| **next** | 15.5.26 (main) | server | SVG RCE, Server Actions DoS, cache poisoning | See §5 |
| **next** | 16.4.0 (admin) | server | 2× unauthenticated RCE | Fix today — see §5 |
| **sharp** | 0.35.3 (admin) | native | libheif / librsvg CVEs | Precondition of admin RCE — bump to ≥0.35.5 |
| **dompurify** | 3.4.16 | browser (via posthog-js) | Critical SAFE_FOR_TEMPLATES bypass | Conditional, low — see §5E |
| **firebase / @grpc/grpc-js** | 11.10.0 / 1.9.16 | mobile app | Unauthorized-cert / error-leak | Conditional (gRPC auth paths only) |

### 4b. DEV / BUILD-ONLY (do NOT ship to users)

| Package | Severity | Pulled in by |
|---|---|---|
| **proxy-addr** 2.0.7 | critical | `shadcn` CLI → express |
| **tinypool** 1.1.1 | critical | `vitest` |
| **vitest** 3.2.7 | critical | dev |
| **happy-dom** | critical | dev (test env) |
| **@modelcontextprotocol/sdk** 1.29.0 | high | `shadcn` CLI |
| **systeminformation**, **vite**, **shadcn** | high | dev tooling |
| **undici** 7.30 / 8.11, **body-parser**, **qs**, **ip-address**, **fast-uri**, **source-map-js**, **zod**, **brace-expansion** | high / mod | eslint, tailwind, jsdom, vitest |

**Command evidence:** `npm ls proxy-addr undici qs body-parser @modelcontextprotocol/sdk systeminformation fast-uri` resolves all of these **only** under `shadcn@4.21.4` (a `devDependency`) and jsdom/vitest. No production route imports them.

---

## 5. Next.js advisories matching your versions

All disclosed 2026-10-05 → 2026-10-22. Patched in **15.5.28** (main line) and **16.4.4**.

### A. GHSA-2464-fhr4-w9xw — Unauthenticated RCE, Image Optimization via SVG (critical)
**Preconditions:** image optimizer reachable + SVG + glibc Linux + `sharp < 0.35.5`.
- Main app: `next.config.js` has **no `images` config** → no `remotePatterns` → remote URLs rejected; **no `next/image` usage** in `src/` (only a raw `<img>` in `src/lib/ui/OptimizedImage.tsx`); root `sharp` resolves **0.35.5** (fixed). → **Not reachable.**
- Admin: `apps/admin/next.config.js:5` `images: { unoptimized: true }` → optimizer off → not reachable. **But** admin `sharp` is **0.35.3** and `apps/admin/package.json` override is `">=0.35.0"`, which permits the vulnerable 0.35.x. → **Fix the override.**

### B. GHSA-673q-mjm6-r5xr — Unauthenticated RCE in `use cache` returning typed arrays (critical, Next 16 only)
- Admin has **zero** `"use cache"` occurrences in `apps/admin/src/**` → **not reachable**. Still upgrade 16.4.0 → 16.4.4.

### C. GHSA-p3m5-59mp-jv5r / CVE-2026-94482 — Server Actions DoS (high)
- Main app **does** use Server Actions (`"use server"` in `src/lib/account-lifecycle.ts`, `routes.ts`, `supabase/actions.ts`, `mfa-actions.ts`, `flow-actions.ts`) → **vector applies** → CPU-exhaustion DoS, no code execution. Fixed in 15.5.28.

### D. GHSA-4jqv-mc3x-m676 / GHSA-mcj8-r9mp-w47p — SSG/ISR cache poisoning (medium)
- `4jqv`: "Apps on Vercel are not affected" + Pages-Router-only → **N/A.**
- `mcj8`: requires a **root-level catch-all page** + SSG/ISR. Repo has **no catch-all route** (scan of `src/app/**/[...]/`: none) → **not reachable.**

### E. GHSA-cg2g-xh64-v4q7 — DOMPurify critical (via posthog-js)
- Requires `SAFE_FOR_TEMPLATES: true` + a DOM-returning mode. `posthog-js` uses dompurify (`dist/product-tours.js`) to sanitize **its own** content, not user input. → **Conditional, low.** Fix is a patch bump to 3.4.17.

---

## 6. Where the stack is strong (evidence)

- **RLS** enabled on 42 tables across 202 hand-authored migrations (`supabase/migrations/`).
- **service_role confined to server**, and RPC grants are **tested**: `src/lib/db/security-rpc-grants.test.ts` (SEC-006/007/012/016), `src/lib/db/migrations.test.ts` (locks `expire_deals`).
- **Nonce-based CSP**, no `unsafe-inline` in `script-src`, HMAC-token `report-uri` (`src/middleware.ts:211-233`).
- **Headers**: HSTS preload, nosniff, CORP, COOP, `X-Frame-Options: DENY` (admin), Permissions-Policy; `poweredByHeader: false`.
- **Admin**: TOTP MFA, `ADMIN_ACCESS_KEY` HttpOnly gate, idle timeout, per-domain session, separate Vercel project.
- **Rate limiting** with a deliberate 3-tier IP-trust order (`src/lib/rate-limit.ts`: x-real-ip → x-vercel-forwarded-for → XFF rightmost), Upstash-backed, lib-fork gate prevents drift.
- **Secrets hygiene**: `.env*` gitignored; `git ls-files` shows **no tracked env/secret files** (only `.env.example`, which contains no real values); pre-commit hook + gitleaks CI; `opencode.json` clean (42 lines — F-01 remediated in working tree); source secret sweep hit only comments/tests.
- Prior **Sept 2026 pentest**: "no externally exploitable vulnerabilities"; all findings marked fixed.

---

## 7. Fix plan (in priority order)

### P1 — Upgrade both Next.js projects
```powershell
# Main app
npm install next@15.5.28

# Admin app — also raise the sharp override
cd apps/admin
npm install next@16.4.4
# edit apps/admin/package.json:
#   "overrides": { "sharp": ">=0.35.5", "postcss": "^8.5.26" }
```

### P2 — Transitive browser / build patches
```powershell
# Root: pin the patched transitive versions
npm install dompurify@3.4.17
npm install postcss@8.5.32
```
Note: the postcss flagged by audit is the copy nested under `next@15.5.26` (8.4.31). The root top-level value (8.5.23) is already above the advisory range (`<=8.5.22`). Upgrading next, or adding a root `overrides: { "postcss": ">=8.5.32", "source-map-js": ">=1.2.2" }`, clears it.

### P3 — The audit CI cannot fail (root cause of the drift)
`.github/workflows/security-audit.yml` runs `npm audit --audit-level=critical` **with `continue-on-error: true`** on every job → it can never red the build. Additionally:
- `apps/mobile` is **not covered** by any audit job.
- **No Dependabot** (`.github/dependabot.yml` absent).

Recommended:
1. Remove `continue-on-error: true` (or switch to failing on `high`).
2. Add an `audit-mobile` job mirroring `audit-admin`.
3. Add `.github/dependabot.yml` for `npm` in `/`, `/apps/admin`, `/apps/mobile`.

### P4 — Mobile (when convenient)
- Dev-only: `npm update vitest tinypool` in `apps/mobile`.
- Review `firebase` / `@grpc/grpc-js`; only material if gRPC-auth paths are used (you use FCM messaging, not Firestore directly).

---

## 8. What is NOT a concern (do not action)

- **PHP CVEs** — you run no PHP.
- **proxy-addr 9.1 critical** — dev-only via `shadcn`; your app reads IPs through `src/lib/rate-limit.ts` with an explicit trust order, not express.
- **tinypool / vitest / happy-dom criticals** — test runners; never in a production bundle.
- **MCP SDK / systeminformation / vite high** — dev tooling.
- **md / minimatch / brace-expansion / eslint chain** — build-time only.

---

## 9. Residual risk / needs validation

- **Admin `sharp` 0.35.3** — the only runtime binary dependency below the patched line. Mitigated by `unoptimized: true`, but bump the override to remove the precondition entirely.
- **Server Actions DoS** (main app) — real vector until next@15.5.28 is deployed; verify with `npm run verify:deploys` after upgrading (see AGENTS.md silent-deploy-skip playbook).
- **Vercel platform behavior** (CDN/WAF/Attack Challenge) is not in source; the Sept pentest observed active mitigation, but this was not re-probed here.
