# Moderation permission matrix — 2026-11-27

Environment: repo working tree `C:\Users\venug\OneDrive\Desktop\SHRISTY`, main app `http://localhost:3000`, admin app `http://localhost:3001`, git HEAD `abb1d5cf` plus the two earlier local commits (`3c6c2881`, `6b8c22da`). Browser: Playwright Chromium (bundled with `@playwright/test`), driver only. No browser profile with an admin session was available.

Decision: **not executed** — no admin identity was available, and creating one would have granted panel privileges.

## Step 1 — the two permission sources, copied from source (not memory)

`apps/admin/src/lib/permissions.ts:14-28`:

```ts
export function moderationPermissionDenied(
  actor: { id: string; role: string; isAdmin: boolean },
  target: ModerationTarget
): { code: string; message: string } | null {
  if (actor.id === target.id) {
    return { code: "self_action_forbidden", message: "You cannot moderate your own content" };
  }
  if (isAdminRole(target) && !adminSuperUsers().has(actor.id)) {
    return {
      code: "admin_target_requires_super_user",
      message: "Only a super user can moderate another admin",
    };
  }
  return null;
}
```

`apps/admin/src/lib/permissions.ts:5-8` — the super-user list is read from the environment at call time:

```ts
export function adminSuperUsers(): Set<string> {
  const raw = process.env.ADMIN_SUPER_USER_IDS ?? "";
  return new Set(raw.split(",").map((s) => s.trim()).filter(Boolean));
}
```

`apps/admin/src/lib/super-admin.ts:12-34`:

```ts
export async function mayActOn(
  admin: ReturnType<typeof createAdminClient>,
  callerId: string,
  targetId: string
): Promise<boolean> {
  const { data: caller, error: callerErr } = await admin
    .from("User")
    .select("admin_role")
    .eq("id", callerId)
    .maybeSingle();
  if (callerErr || !caller) return false;

  const { data: target, error: targetErr } = await admin
    .from("User")
    .select("isAdmin, role")
    .eq("id", targetId)
    .maybeSingle();
  if (targetErr || !target) return false;

  const targetIsAdmin = target.isAdmin === true || target.role === "ADMIN";
  if (!targetIsAdmin) return true;
  return caller.admin_role === "SUPER_ADMIN";
}
```

Which one governs `POST /api/moderation`:

```
apps/admin/src/app/api/moderation/route.ts:252:  const denied = moderationPermissionDenied(actor, target);
```

Exactly one match for `moderationPermissionDenied|mayActOn` in that route: `moderationPermissionDenied` at line 252. `mayActOn` is not called by this route. **`moderationPermissionDenied` is the authoritative source for `/api/moderation`**; it denies self-action and denies an admin target unless the actor id is in `ADMIN_SUPER_USER_IDS`. `mayActOn` governs other admin surfaces (it requires the caller's DB `admin_role === "SUPER_ADMIN"` and fails closed on unreadable rows) and never runs on this path.

`ADMIN_SUPER_USER_IDS` is **not set** in `apps/admin/.env.local` nor in the root `.env.local` (prerequisite P5, names only, values never printed), so `adminSuperUsers()` returns an empty set locally: every admin target is denied for every actor in this environment, including a true super user.

## Step 2 — reproduce the reported failure with the real endpoint

Not executed. No admin session exists: the admin app requires the `gn_admin_gate` cookie (`ADMIN_ACCESS_KEY`), a password login, and a TOTP challenge (`gn_admin_mfa`). No e2e admin-login helper exists in `tests/e2e/helpers.ts`, and minting an `isAdmin` user against the live Supabase project would be a real privilege grant, not a test fixture. No request URL, status, or body was captured, so no row of the observation table can be filled from runtime.

## Step 3 — allow/deny matrix

| Actor | Target | Expected | Observed | Executed? |
|---|---|---|---|---|
| Admin A | own video | `403 self_action_forbidden` | — | not executed |
| Admin A | Creator C's video, target is non-admin | allowed (`200`) | — | not executed |
| Admin A | Admin B's video, A not in `ADMIN_SUPER_USER_IDS` | `403 admin_target_requires_super_user` | — | not executed |
| Admin A | Admin B's video, A in `ADMIN_SUPER_USER_IDS` | allowed (`200`) | — | not executed |

Why each row is unexecuted: Admin A and Admin B do not exist as test fixtures; Creator C needs a hand-uploaded video that the operator is willing to lose; and the fourth row additionally requires writing `ADMIN_SUPER_USER_IDS` into the admin app's environment, which is a configuration change outside this runbook's read-only boundary.

## Step 4 — decision

**not executed.** No moderation request was sent, no target was touched, and neither permission module was changed. The source-level answer above is the only claim this file makes: `/api/moderation` enforces `moderationPermissionDenied`, an admin targeting another admin is denied unless the actor id is in `ADMIN_SUPER_USER_IDS`, and that list is empty in this environment.

The reported moderation symptom is therefore **unresolved, not disproved**. Per Task 5 Step 3 the required wording is: *no implementation change; the reported symptom was not reproducible in this environment; re-open only with the user's exact device/browser/step sequence* — here, additionally with the acting admin account and the identity of the target video, because the third matrix row (an admin acting on another admin's content) is the branch that most often explains this report, and it cannot be told apart from a real defect without those two facts.

## What would make this executable

1. An admin login the user is willing to lend (gate key + password + TOTP), used only to read the queue and replay one action.
2. The target video id and whether its owner has `isAdmin = true` or `role = "ADMIN"` — that single fact selects between "expected control" and "real defect".
