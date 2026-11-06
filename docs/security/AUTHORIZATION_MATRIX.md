# GETNAYI — AUTHORIZATION MATRIX

- **Date**: 2026-11-06 · **Mode**: READ-ONLY.

Legend: ✅ allowed · 🚫 denied · N/A not applicable · 🛡 server-enforced · UI client-only.

## 1. Route-level matrix (main)

| Route | Guest | User | Creator (capability) | Brand (approved) | Admin |
|---|---|---|---|---|---|
| `/`, `/feed`, `/search`, `/discover`, `/trending`, `/video/*`, `/product/*`, `/u/*`, `/creator/*`, `/brand/*`, `/deals`, `/pricing`, `/category`, `/best/*`, legal/public | ✅ | ✅ | ✅ | ✅ | ✅ |
| `/login`, `/signup`, `/forgot-password`, `/reset-password`, `/auth/callback`, `/auth/verify-email`, `/auth/verified`, `/offline` | ✅ | redirected (resolveDestination) | redirected | redirected | redirected |
| `/settings*`, `/profile*`, `/saved`, `/activity`, `/alerts` | 🚫 → /login | ✅ | ✅ | ✅ | ✅ |
| `/upload` | 🚫 | 🚫 | ✅ | ✅ (if creatorCapability) | ✅ |
| `/creator/setup` | 🚫 | 🚫 (flow) | ✅ (if CREATOR_SETUP_REQUIRED) | N/A | ✅ |
| `/creator/workspace` | 🚫 | 🚫 | ✅ (CREATOR_ACTIVE) | N/A | ✅ |
| `/brand/application` | 🚫 | ✅ (intro/form/pending) | ✅ | ✅ (approved view) | ✅ |
| `/settings/billing` | 🚫 | ✅ (checklist + read-only plans) | ✅ (Buy) | ✅ (Buy) | ✅ |
| `/account/pending`, `/account/reactivate` | 🚫 | ✅ (if lifecycle state) | ✅ | ✅ | ✅ |
| `/delete-account` | 🚫 | ✅ | ✅ | ✅ | ✅ |

## 2. API route matrix

| API | Guest | User | Admin/Service-role |
|---|---|---|---|
| `/api/auth/*` (login/signup/otp/reset) | ✅ (rate-limited) | ✅ | ✅ |
| `/api/me/*`, `/api/billing/checkout|verify|plan-change|cancel|status`, `/api/creator/application`, `/api/feedback` | 🚫 401 | ✅ | ✅ |
| `/api/upload*` | 🚫 | ✅ (capability gate) | ✅ |
| `/api/webhooks/razorpay` | ✅ (signature only) | ✅ | ✅ |
| `/api/cron/*` | 🚫 (CRON_SECRET) | 🚫 | ✅ |
| admin `/api/*` | 🚫 (proxy 404) | 🚫 | ✅ (service-role) |

## 3. RLS summary (verified via migrations)

| Table | Policy | Role |
|---|---|---|
| `User` | plan/lifecycle columns write-protected (REVOKE + trigger); read row via auth.uid() RPCs | service_role writes |
| `CreatorApplication` | GET/POST self-scoped RPCs; admin approve/reject service_role | |
| `BrandApplication` | same pattern | |
| `EliteGrant` | read-own, one open row | |
| `Video` | published select public; creator CRUD own; media queue service_role | |
| `Product` | published select public; admin all | |
| `Follow/Like/Save/Comment` | self-scoped RLS | |
| `PlanEvent` | append-only, service_role | |
| `webhook_events` | insert service_role (idempotent claim) | |
| `security_events` | insert service_role (write-only for clients) | |

## 4. Entitlement matrix

| Feature | FREE | PRO | GOLD | ELITE | ADMIN |
|---|---|---|---|---|---|
| Upload video | 4/mo | 20/mo | 60/mo | 100/mo | unlimited (admin treated as creator) |
| Product tags/links | ✅ | ✅ | ✅ | ✅ | ✅ |
| Analytics | 🚫 | ✅ | ✅ | ✅ | ✅ |
| Priority moderation | 🚫 | ✅ | ✅ | ✅ | ✅ |
| Verified badge | 🚫 | ✅ | ✅ | ✅ | ✅ |
| Max resolution | 720p | 1080p | 1080p | 1080p | 1080p |

## 5. Gaps confirmed

| # | Finding | Severity |
|---|---|---|
| A1 | No hard email-verification gate (by design). | Info |
| A2 | `P_BRAND` role + `CreatorApplication` approval both derive capability — ensure no implicit cross-activation (verified: only explicit approve RPC changes roles). | OK |
| A3 | Admin "user management" has purge endpoint (`/api/users/[id]/purge`) — service-role gated. | OK |
| A4 | Public `/pricing` shows "Get plan" → `/settings`; unauthenticated clicks bounce to login (acceptable). | Info |
