# GETNAYI — SETTINGS INFORMATION ARCHITECTURE

- **Date**: 2026-11-06 · **Mode**: READ-ONLY.

## 1. Current Settings IA (verified)

`/settings` (`SettingsClient.tsx`) groups rows as:

| Group | Rows |
|---|---|
| **Account** | Personal · Creator · Brand (from `accountSection` = `getAccountPaths`) |
| **General** | Notifications · Price alerts · Deals · Your videos (creator only) |
| **Subscription** | Plan & billing (`canSeeBilling` gated) |
| **Trust** | Privacy · Security · Blocked accounts |
| **Data** | (DOWNLOADS: export data, delete account — verified in `DATA` group at lines ~179+) |
| **Feedback** | Send feedback |
| **Help** | Help center (public `/help`) |

Routes: `/settings/billing`, `/settings/account`, `/settings/security`, `/settings/notifications`, `/settings/privacy`, `/settings/blocked`, `/settings/legal` (+ `/settings/legal/consent`), `/settings/feedback`, `/settings/media` (+ analytics).

## 2. Mapping to the target IA

| Target group | Current home | Verdict |
|---|---|---|
| Personal profile | `/profile` + `/profile/edit` | **Keep outside settings** (matches "personal account" but not in Settings nav; fine — profile is a top-level page). |
| Preferences | no dedicated page; notifications/privacy cover it | **Gap**: add `/settings/preferences`? Currently optional — content prefs live in profile/onboarding (legacy). Earmark as optional. |
| Creator account | Account → Creator row (`creatorPathState`) → `/creator/workspace` or apply | ✔ correct |
| Brand account | Account → Brand row (`brandState`) → `/brand/application` | ✔ correct |
| Plan & billing | `/settings/billing` (Subscription group) | ✔ correct |
| Security & login | `/settings/security` (+ `/security` public) | ✔ correct |
| Notifications | `/settings/notifications` | ✔ correct |
| Privacy & data | `/settings/privacy` (+ export/delete) | ✔ correct |
| Blocked accounts | `/settings/blocked` | ✔ correct |
| Legal & consent | `/settings/legal` + `/settings/legal/consent` | ✔ correct |
| Account management | `/settings/account` (deactivate/delete) + `/account/pending`, `/account/reactivate` | ✔ correct |
| Help & feedback | `/settings/feedback` + public `/help` | ✔ correct |

- Workspace/analytics/upload/deals are correctly **outside** personal settings (creator/workspace, settings/media, upload, deals/settings/billing).
- No route aliases or migrations needed. The current IA is coherent and matches the target; the only *soft* gap is a standalone "Preferences" page (optional) and that `/settings/account` holds lifecycle actions (aligned with target).

## 3. Consistency requirement (Phase 6)

After mutations, these must refresh (all verified to call `router.refresh()` or depend on flow state):
- `BillingClient` → `router.refresh()` after checkout/plan-change/apply (BillingClient.tsx:203, 273).
- `CreatorApplication` submits → `onSubmitted` → `refresh()` (BillingClient.tsx:99).
- `SettingsClient` reads `accountSection` fresh per request (server component; no client cache).
- Flow gate re-evaluates server-side every request — no stale client role is trusted (client only reads `SESSION_MARKER_COOKIE` presence).
- AppBar/nav (`PersistentChrome`, `SideNav`) rely on `useApp` store, which is hydrated from `/api/flow/state` (authoritative).

No stale-state defect found in Settings.
