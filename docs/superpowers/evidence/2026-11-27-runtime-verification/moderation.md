# Moderation permission matrix — 2026-11-27 / fixed 2026-11-28

Environment: repo working tree `C:\Users\venug\OneDrive\Desktop\SHRISTY`, admin app `http://localhost:3001`, Playwright Chromium, synthetic admins/videos created against the live Supabase project and hard-deleted after the probe. Full trace: `moderation-probe.json`.

## Root cause

Two different super-user sources existed:

- `apps/admin/src/lib/permissions.ts` read the undocumented env list `ADMIN_SUPER_USER_IDS` and denied an admin target unless the actor id appeared in it. The list is unset in both `.env.local` files and is not documented in either `.env.example`, so **every** actor was denied for an admin-owned video — including a genuine super user.
- `apps/admin/src/lib/super-admin.ts:mayActOn()` uses the DB `User.admin_role === "SUPER_ADMIN"` and fails closed on unreadable rows. It already governs the other peer-admin surfaces (`/api/users`, `/api/brands`).

`POST/PATCH /api/moderation` called only `moderationPermissionDenied`, never `mayActOn`. The two real admins in the project both have `admin_role = null`, so the only admin-owned video was unmoderatable by anyone. That is a real dead end, not just a policy message.

## Fix

- `moderationPermissionDenied(actor, target, mayActOnTarget = false)` now takes the peer-admin decision as an explicit argument; self-action stays an unconditional first check.
- `/api/moderation` PATCH computes that argument with `mayActOn(admin, auth.user.id, creator.id)` before calling the predicate.
- The env-based `adminSuperUsers()` helper and its test were removed; no new privilege is granted silently. Designating a moderator for peer-admins is now the same DB decision as everywhere else in the panel.

Tests were written first and watched fail: `allows a DB SUPER_ADMIN to moderate another admin's video` returned **403** before the fix (expected 200). After the fix both that test and all 18 pre-existing route tests pass. `permissions.test.ts` was updated to the new explicit-argument API.

## Live permission matrix (real HTTP, real sessions)

Three synthetic admins were created (`ADMIN` + `isAdmin=true`): one `SUPER_ADMIN`, two ordinary admins (one owning a PENDING video, one as actor). Each session completed the gate cookie, password login and TOTP challenge before the request; `Origin` was set to the admin origin. All three videos were disposable.

| Actor | Target | Result |
| --- | --- | --- |
| DB `SUPER_ADMIN` | other admin's PENDING video | **200 `{"ok":true}`**; video moved to `REJECTED` |
| DB `SUPER_ADMIN` | own PENDING video | **403** `You cannot moderate your own content` |
| ordinary admin | other admin's PENDING video | **403** `Only a super user can moderate another admin`; video stayed PENDING |

Two earlier failed probe attempts were configuration issues in the probe, not product behaviour: `page.request` initially omitted `Origin` (proxy `FORBIDDEN_ORIGIN`), and admins without TOTP are redirected by the proxy to `/security` before any API route runs. The final probe enrolled TOTP on the synthetic accounts and supplied the origin header.

## Cleanup

All 3 synthetic videos, 3 public `User` rows, 3 auth users, the `CreatorModerationVerdict` row and the `Notification` row were deleted. `admin_audit_log` is append-only by design — the probe's gate/session audit rows remain and are noted here rather than removed. No real video, real account or role was changed.

## Decision

**Resolved.** The denial path is correct and now reachable in both directions: a designated DB super user can moderate a peer admin's video, while self-action and ordinary peer-admin targeting remain blocked with the existing UI-visible messages. Production needs no env var; an operator who wants this capability must set `admin_role = 'SUPER_ADMIN'` on the chosen admin (the same designation the Users and Brands surfaces already use).
