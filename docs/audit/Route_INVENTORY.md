# ROUTE INVENTORY — Getnayi

## Main App Routes (`src/app/`)

### Route Groups

| Group | Purpose | Auth Required |
|---|---|---|
| `(main)` | Public app: feed, search, profile, upload, product, creator pages | Varies per page |
| `(auth)` | Auth flows: login, signup, forgot-password, reset-password, onboarding | Public |
| `api` | REST API endpoints | Varies per endpoint |
| `auth` | Auth callbacks: callback, callback/recovery, verify-email | Varies |

### (main) Routes — Public App Pages

| Path | Protected | Description |
|---|---|---|
| `/` | No | Root redirect |
| `feed` | No | Main feed page |
| `search` | No | Search page |
| `search/results` | No | Search results |
| `discover` | No | Discover page |
| `trending` | No | Trending content |
| `product/[id]` | No | Product detail |
| `video/[id]` | No | Video detail |
| `video/[id]/comments` | No | Video comments |
| `creator/[id]` | No | Creator profile |
| `brand/[id]` | No | Brand profile |
| `category/[id]` | No | Category listing |
| `best/[slug]` | No | Best products |
| `about` | No | About page |
| `contact` | No | Contact page |
| `privacy` | No | Privacy policy |
| `saved` | Yes | Saved videos |
| `profile` | Yes | Own profile |
| `profile/edit` | Yes | Edit profile |
| `profile/followers` | No | List followers |
| `profile/following` | No | List following |
| `settings/*` | Yes | All settings sub-routes |
| `settings/billing` | Yes | Subscription/billing |
| `settings/legal/*` | Yes | Legal consent |
| `settings/notifications` | Yes | Notification prefs |
| `settings/security` | Yes | Security settings |
| `settings/privacy` | Yes | Privacy settings |
| `settings/media` | Yes | Media library |
| `settings/media/[id]/analytics` | Yes | Video analytics |
| `upload` | Yes | Upload page |
| `upload/share` | Yes | Share target handler |
| `u/[username]` | No | User by username |
| `activity` | No | Activity feed |
| `alerts` | Yes | Product alerts |
| `legal/*` | No | Legal documents |

### (auth) Routes — Authentication

| Path | Description |
|---|---|
| `login` | Sign in page |
| `signup` | Sign up page |
| `forgot-password` | Password reset request |
| `reset-password` | Password reset form |
| `onboarding` | Post-signup onboarding |
| `account/pending` | Pending account state |
| `account/reactivate` | Reactivation flow |
| `delete-account` | Account deletion |

### Auth Callbacks

| Path | Description |
|---|---|
| `auth/callback` | OAuth callback router |
| `auth/callback/recovery` | Recovery callback |
| `auth/verify-email` | Email verification |

## Admin App Routes (`apps/admin/src/app/`)

### Structure

| Directory | Purpose |
|---|---|
| `(panel)` | Protected admin pages (require auth + admin + MFA) |
| `api/` | Admin REST API endpoints |
| `auth/callback` | OAuth callback |
| `gate/route.ts` | Secret-link gate handler |
| `login/page.tsx` | Password login |
| `login/mfa/page.tsx` | TOTP MFA challenge |

### Admin Middleware

**DISCREPANCY**: AGENTS.md claims `apps/admin/src/middleware.ts` exists and gates all routes. The actual file is `apps/admin/src/proxy.ts` — a Next.js 16 proxy file that does NOT export `middleware` as default. This means **Next.js does NOT execute it as middleware**. The gate-key, MFA, and idle-timeout logic in `proxy.ts` is currently **dead code** — the admin panel is effectively unauthenticated.

### (panel) Pages — Admin Panel

| Path | Description |
|---|---|
| `/` | Redirects to `/dashboard` |
| `dashboard` | Admin dashboard |
| `videos` | Video moderation list |
| `users` | User management |
| `moderation` | Content moderation |
| `analytics` | Analytics dashboard |
| `brands` | Brand management |
| `catalog` | Product catalog |
| `categories` | Category management |
| `comments` | Comment moderation |
| `creators` | Creator management |
| `earnings` | Creator earnings panel ⚠️ **REMOVAL TARGET** |
| `reports` | Report moderation |
| `referrals` | Referral program management ⚠️ **REMOVAL TARGET** |
| `settings` | App settings |
| `security` | Security settings (MFA enrollment) |
| `storage` | Storage management |
| `uploads` | Upload management |
| `waitlist` | Waitlist management |
| `pricing` | Plan configuration |
| `audit-logs` | Audit trail |
| `pilots` | Brand pilot programs |
| `brand-dashboard` | Brand dashboard ⚠️ **REMOVAL TARGET (affiliate revenue)** |
| `legal/*` | Legal document management |
| `maintenance` | Maintenance controls |
| `notifications` | Notification management |
| `profile` | Admin profile |
| `scaling` | Scaling controls |
| `push-health` | Push delivery health |
| `search-misses` | Search miss tracking |
| `api-keys` | API key management |
| `backup` | Database backups |
| `support` | Support tickets |
| `legal-pending` | Pending legal documents |

### API Endpoints — Admin

| Path | Method | Auth |
|---|---|---|
| `/api/analytics` | GET | Admin |
| `/api/audit-logs` | GET | Admin |
| `/api/brand-dashboard` | GET | Admin ⚠️ **REMOVAL** |
| `/api/brands` | GET | Admin |
| `/api/catalog` | GET | Admin |
| `/api/categories` | GET, POST | Admin |
| `/api/categories/[id]` | GET, PATCH, DELETE | Admin |
| `/api/comments` | GET, POST | Admin |
| `/api/counts` | GET | Admin |
| `/api/creators` | GET | Admin |
| `/api/earnings` | GET, POST ⚠️ **REMOVAL** | Admin |
| `/api/health/detailed` | GET | Admin (health checks); public liveness/readiness are `/api/health/live` and `/api/health/ready` |
| `/api/intent` | GET | Admin |
| `/api/legal` | GET, POST | Admin |
| `/api/legal/[id]` | GET, PATCH | Admin |
| `/api/legal/pending` | GET | Admin |
| `/api/legal/versions/[id]` | GET | Admin |
| `/api/maintenance` | GET, POST | Admin |
| `/api/me` | GET | Admin |
| `/api/moderation` | GET, POST | Admin |
| `/api/notifications` | GET | Admin |
| `/api/pilots` | GET, POST | Admin |
| `/api/pilots/[id]` | GET, PATCH | Admin |
| `/api/pilots/[id]/products` | GET, POST | Admin |
| `/api/pricing` | GET, POST | Admin |
| `/api/promotions` | GET, POST | Admin |
| `/api/promotions/[id]/decide` | POST | Admin |
| `/api/push-health` | GET | Admin |
| `/api/referrals` | GET ⚠️ **REMOVAL** | Admin |
| `/api/reports` | GET | Admin |
| `/api/reports/[id]` | GET, PATCH | Admin |
| `/api/scaling` | GET | Admin |
| `/api/search-misses` | GET | Admin |
| `/api/security-events` | GET, POST | Admin |
| `/api/settings` | GET, PATCH | Admin |
| `/api/storage` | GET | Admin |
| `/api/uploads` | GET | Admin |
| `/api/users` | GET | Admin |
| `/api/users/[id]/purge` | DELETE | Admin |
| `/api/videos` | GET | Admin |
| `/api/waitlist` | GET, POST | Admin |
| `/api/webhooks` | POST | Admin |

## Middleware Files

| App | File | Active? |
|---|---|---|
| Main | `src/middleware.ts` | ✅ Yes |
| Admin | `apps/admin/src/proxy.ts` | ❌ No — missing `export default middleware` |
| Admin | `apps/admin/src/middleware.ts` | ❌ Does not exist (AGENTS.md claims it does) |

## Key Route Protection Gaps

1. **Main app**: No `/admin*` redirect. AGENTS.md documents it; code doesn't implement it.
2. **Admin app**: `proxy.ts` is dead code. No middleware export means the gate-key → session → MFA → idle-timeout chain is **never enforced**.
3. **Admin API**: All admin routes rely on `proxy.ts` for protection. Since it's dead, admin APIs are accessible without authentication.