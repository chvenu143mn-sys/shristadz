# Runtime Verification Runbook for Moderation, Sign-Out, Recovery, and Upload Control

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Produce runtime evidence that either reproduces or fails to reproduce four reported user-flow defects, so each flow is either fixed against an observed cause or explicitly left unchanged.

**Architecture:** No product code changes in this plan. Each task is a read-only or reversible observation performed against a local dev environment (main app `:3000`, admin app `:3001`), recorded in `docs/superpowers/evidence/2026-11-27-runtime-verification/RESULTS.md` with the exact request/response, console output, viewport, and account identities used. The final task converts those observations into a per-flow decision: reproduced → write a follow-up implementation plan; not reproduced → record the negative result and leave the code alone.

**Tech Stack:** Next.js dev servers, Chrome DevTools (Network + Console + device emulation), Playwright for the upload and sign-out flows, Supabase SQL via the MCP/SQL editor for permission facts, PowerShell for commands.

**Spec:** `docs/superpowers/specs/2026-11-27-ops-and-user-flow-fixes-design.md` (Stage 0 → read-only runtime verification; Stage 2 → runtime-confirmed follow-ups only).

## Global Constraints

- **Evidence before code.** Do not modify any file under `src/` or `apps/admin/src/` during this plan. The only files created are under `docs/superpowers/evidence/2026-11-27-runtime-verification/`.
- **Do not weaken authentication or authorization** to make an observation succeed. If a gate blocks you, record the gate and stop that task.
- **Never perform live moderation on a real user's content as a diagnostic.** Use a video owned by a designated test creator account, or a video you upload yourself for this purpose. If no safe target exists, record the permission facts from SQL and mark the live action **not executed**.
- **No production mutations.** Enabling maintenance mode, changing plans, sending campaigns, or deleting accounts are all out of bounds for this plan.
- **Record negative results.** "Not reproduced" is a valid, required outcome. Do not invent a cause for a symptom you could not see.
- Preserve every pre-existing working-tree change; do not stage, revert, or clean unrelated files.
- Completion gate still applies to the *repository state*: since this plan changes no code, `npm run typecheck` + `npm run lint` must be run at the end to prove the tree is still clean, and `npm run test:visual` is not required.
- Do not commit until the user authorizes it. Evidence files are documentation, not an implementation.

## Environment prerequisites

Run these before Task 1 and record the results in `RESULTS.md`. A failure here invalidates every downstream observation, so do not skip it.

- [ ] **P1: Build directory is outside OneDrive.** `.next` on OneDrive corrupts mid-run (`MODULE_NOT_FOUND` under `.next/server`). Confirm with:

```powershell
Get-Item .next | Select-Object FullName, LinkType, Target
```

Expected: `LinkType = Junction` with a target under `%LOCALAPPDATA%\getnayi\next-cache\root\build`. If it is a real directory inside OneDrive, stop and follow the AGENTS.md dev-copy procedure before continuing.

- [ ] **P2: Main app dev server.** In one terminal:

```powershell
npm run dev
```

Wait for `Ready`, then confirm:

```powershell
curl.exe -s -o NUL -w "%{http_code}\n" http://localhost:3000/feed
```

Expected: `200` (or `307` to `/login` if unauthenticated — both prove the server is up). Record which.

- [ ] **P3: Admin app dev server.** In a second terminal:

```powershell
cd apps/admin; npm run dev
```

Confirm:

```powershell
curl.exe -s -o NUL -w "%{http_code}\n" http://localhost:3001/login
```

Expected: `200`. If nested admin API routes 404, restart the admin dev server once — the known Turbopack stale-route-registry quirk, not a defect.

- [ ] **P4: Test identities.** Record, without printing secrets:

| Identity | Purpose | Required properties |
|---|---|---|
| Admin A | acting moderator, sign-out, admin API calls | `isAdmin = true`; note `role` and `admin_role` |
| Admin B | "another admin" target for the permission matrix | `isAdmin = true`, different id from A |
| Creator C | owns the moderation target video | `role` in `CREATOR`/`BRAND`, `isAdmin = false` |
| Viewer D | an ordinary account for the sign-out/recovery browser profile | no admin flags |

Fetch the facts with one query (read-only):

```sql
select id, username, role, "isAdmin", "admin_role", "accountStatus"
from "User"
where id in ('<ADMIN_A>', '<ADMIN_B>', '<CREATOR_C>', '<VIEWER_D>');
```

Record the returned rows verbatim in `RESULTS.md`. Ids are not secrets; emails and tokens are — never paste those.

- [ ] **P5: Confirm whether `ADMIN_SUPER_USER_IDS` is configured, without printing values.**

```powershell
node -e "const v=process.env.ADMIN_SUPER_USER_IDS; console.log(v ? 'set, entries='+v.split(',').filter(Boolean).length : 'unset')"
```

Also check whether Admin A's id appears in it, recording only `contains_actor = yes|no`:

```powershell
node -e "const ids=(process.env.ADMIN_SUPER_USER_IDS||'').split(',').map(s=>s.trim()); console.log('contains_actor='+(ids.includes('<ADMIN_A>')?'yes':'no'))"
```

The variable may be set only in `.env.local`, not in the shell. If the shell reports `unset`, read `.env.local` names only and re-run inside the admin process context — do not print the value into the evidence file.

---

### Task 1: Moderation permission matrix (read-only first, one reversible action only if a safe target exists)

**Files:**
- Create: `docs/superpowers/evidence/2026-11-27-runtime-verification/moderation.md`
- Read-only: `apps/admin/src/lib/permissions.ts`, `apps/admin/src/lib/super-admin.ts`, `apps/admin/src/app/api/moderation/route.ts`

**Interfaces:**
- Consumes: `POST /api/moderation` body `{ id, status, reason }`; actor identity from the admin session cookie; `moderationPermissionDenied(actor, target)`; `ADMIN_SUPER_USER_IDS`.
- Produces: a completed allow/deny matrix and a statement of which permission source actually governed the observed response.

- [ ] **Step 1: Establish the two permission sources from source, not memory**

Re-read these exact predicates and copy them into the evidence file:

```powershell
Get-Content apps/admin/src/lib/permissions.ts | Select-Object -First 30
Get-Content apps/admin/src/lib/super-admin.ts | Select-Object -First 36
```

Record:
- `moderationPermissionDenied` denies self-action, and denies an admin target unless the actor id is in `ADMIN_SUPER_USER_IDS`.
- `mayActOn` denies unless the caller's DB `admin_role === "SUPER_ADMIN"` (fail-closed on unreadable rows).
- Grep which one `/api/moderation` actually calls:

```powershell
Select-String -Path apps/admin/src/app/api/moderation/route.ts -Pattern "moderationPermissionDenied|mayActOn"
```

Expected today: one match, `moderationPermissionDenied` at line 252. Record it. This is the fact that resolves "which source is authoritative for this route".

- [ ] **Step 2: Reproduce the reported failure with the real endpoint, without changing any content**

Sign in to the admin app as **Admin A**, open the moderation queue, and either use the UI action the user reported or replay it in DevTools:

1. Open `http://localhost:3001/moderation` as Admin A.
2. In DevTools → Network, preserve log.
3. Trigger the moderation action that failed for the user (record which one, and which video/creator was the target).
4. Copy the request URL, method, request body, response status, and response body into `moderation.md`.

Capture the exact failing shape. Record one of:

| Observation | Meaning |
|---|---|
| `403` with `self_action_forbidden` | Actor and target are the same account — expected control, not a bug |
| `403` with `admin_target_requires_super_user` | Target is an admin and `ADMIN_SUPER_USER_IDS` does not contain the actor — expected control |
| `403` from `requireAdminWithRateLimit` | Session/gate problem, unrelated to moderation permissions |
| `200` but no visible change in the queue | UI refresh problem, not a permission problem |
| `400`/`409` with a transition or readiness message | State-machine control, not a permission problem |

- [ ] **Step 3: Fill the allow/deny matrix without acting on real users**

Do **not** execute rows marked *not executed* unless a throwaway video exists that you uploaded for this purpose and are willing to lose.

| Actor | Target | Expected | Observed | Executed? |
|---|---|---|---|---|
| Admin A | own video | `403 self_action_forbidden` | | |
| Admin A | Creator C's video, target is non-admin | allowed (`200`) | | |
| Admin A | Admin B's video, A not in `ADMIN_SUPER_USER_IDS` | `403 admin_target_requires_super_user` | | |
| Admin A | Admin B's video, A in `ADMIN_SUPER_USER_IDS` | allowed (`200`) | | |

The third row is the one that most often explains a reported "moderation is broken": an admin trying to moderate another admin's content. Confirm the target creator's `role`/`isAdmin` from the Step P4 query — if the target *looks* like a creator in the UI but has `isAdmin = true`, that is the whole cause.

- [ ] **Step 4: Decide**

Write one of:

- **Reproduced** + the concrete cause from Steps 2–3 → the follow-up plan must preserve self-action and non-super-user restrictions and change only the wrong branch. Do not change either predicate until Step 3 proves which one produced the observed response.
- **Not reproduced** (the allowed case returns `200` and the queue updates) → record it, and leave both permission modules unchanged. State explicitly that the reported symptom could not be reproduced and what the user's target account was.

---

### Task 2: Sign-out confirmation sheet

**Files:**
- Create: `docs/superpowers/evidence/2026-11-27-runtime-verification/signout.md`
- Read-only: `src/app/(main)/settings/SettingsClient.tsx:354-391`, `src/lib/supabase/actions.ts`

**Interfaces:**
- Consumes: the Sign out row (`setConfirmingLogout(true)`), the `Sheet` with `open={confirmingLogout}`, Cancel (`setConfirmingLogout(false)`), Confirm (`handleLogout` → `signOut()`).
- Produces: proof that the sheet opens, that Cancel preserves the session, and that Confirm ends it.

- [ ] **Step 1: Capture the pre-state as Viewer D**

In Chrome on `http://localhost:3000`, sign in as Viewer D. Then in DevTools → Application → Cookies, record the **names only** of the `sb-*` cookies and their presence. Do not copy values.

Confirm the session is live:

```powershell
curl.exe -s -o NUL -w "%{http_code}\n" -b "<cookie header>" http://localhost:3000/api/me
```

Expected: `200`. Record only the status.

- [ ] **Step 2: Open the sheet and record what the browser actually shows**

1. Navigate to `http://localhost:3000/settings`.
2. Click the **Sign out** row (it is the last row, after the DATA section).
3. Screenshot the viewport; save as `docs/superpowers/evidence/2026-11-27-runtime-verification/signout-open.png`.
4. Record: heading text (`Sign out?`), both button labels (`Cancel`, `Sign out`), and whether the sheet is inside the viewport at the current size. Repeat at 390×844 and at 1440×900 and record both screenshots.

An unverified report of "the confirmation does not appear" usually means the sheet opened below the fold or behind the bottom nav. Every `Sheet` in this app is a native `<dialog class="ui-sheet-panel">` (`src/lib/ui/Sheet.tsx:84-95`), so confirm it is genuinely open and measure its box from DevTools:

```js
(() => { const el = document.querySelector('dialog.ui-sheet-panel'); if (!el) return 'no dialog'; const r = el.getBoundingClientRect(); return { open: el.open, top: r.top, bottom: r.bottom, h: innerHeight, visible: r.top < innerHeight && r.bottom > 0 }; })()
```

- [ ] **Step 3: Prove Cancel keeps the session**

Click **Cancel**, then run the same `/api/me` request from Step 1 with the current cookies. Expected: still `200`, and the page is still on `/settings`. Record the status.

- [ ] **Step 4: Prove Confirm signs out**

Re-open the sheet, click **Sign out**, and wait for navigation. Record:

- the URL it lands on (expected: `/login`, or `/feed` if the app redirects guests),
- the `sb-*` cookie names still present (expected: none),
- the `/api/me` status (expected: `401`).

- [ ] **Step 5: Decide**

- **Reproduced failure** (sheet never opens, Cancel signs out, or Confirm does nothing) → record the failing branch from `SettingsClient.tsx:354-391`/`handleLogout` and write a follow-up plan keyed to that branch only.
- **Not reproduced** → record "confirmation sheet verified end to end; no change made", with the two screenshots and the three status codes.

---

### Task 3: Password recovery, valid and invalid

**Files:**
- Create: `docs/superpowers/evidence/2026-11-27-runtime-verification/recovery.md`
- Read-only: `src/app/auth/callback/recovery/route.ts`, `src/app/auth/callback/route.ts`, `src/components/auth/RecoveryInterceptor.tsx`, `src/app/(auth)/forgot-password/*`, `src/app/(auth)/reset-password/*`

**Interfaces:**
- Consumes: `GET /auth/callback/recovery?code=...` → `302 /reset-password` on success, `302 /forgot-password?error=expired` on exchange failure, `302 /forgot-password?error=missing_code` with no code.
- Produces: which branch the browser actually takes for a valid link and for a spent/expired link.

- [ ] **Step 1: Request a real reset email for Viewer D**

On `http://localhost:3000/forgot-password`, submit Viewer D's address. Record the response status of the underlying Supabase call from DevTools (expected `200`) and whether the UI shows its "check your email" state. Do not paste the email address into the evidence file; use `Viewer D`.

Note: `@getnayi.test` addresses can never receive mail (GoTrue rejects reserved `.test` domains), so Viewer D must be a real, deliverable address you control.

- [ ] **Step 2: Follow the valid link with the Network tab open**

Open the email, copy the link target, and load it in the same browser profile. Record, in order:

1. The full callback URL path and its query **keys** (`code`, `type`, `redirect_to` — omit the values except `type`),
2. The `302` `Location` from `/auth/callback/recovery`,
3. Whether `/reset-password` renders the form or bounces,
4. Any console line from `RecoveryInterceptor` (e.g. a `PASSWORD_RECOVERY` event),
5. Whether `GET /api/me` returns `200` on the reset page (a recovery session exists) — record the status only.

Expected on success: callback → `302 /reset-password`, form renders, `/api/me` `200`.

- [ ] **Step 3: Reuse the same link to simulate an expired/spent link**

Load the same callback URL a second time. Record:

- the `302` target (expected `/forgot-password?error=expired`),
- the banner text on `/forgot-password`,
- whether the user can request a new link from that page without a dead end.

Also load `/auth/callback/recovery` with the `code` parameter removed. Expected: `302 /forgot-password?error=missing_code` and a visible message, not a blank page.

- [ ] **Step 4: Capture the failure the user reported, if it still occurs**

If the user's symptom was "the reset link goes to the feed" or "I am signed out on the reset form", reproduce it before concluding anything. Record which of these it was:

| Symptom | Probe |
|---|---|
| Lands on `/feed` instead of the reset form | the `Location` of the callback response in Step 2 |
| Reset form says session missing | `/api/me` status on `/reset-password` |
| Reset succeeds but old password still works | attempt login with the old password after the reset (expected: rejected) |
| Link always says expired, even immediately | Step 2's response headers and `type` value |

- [ ] **Step 5: Decide**

- **Reproduced** → isolate the branch (callback exchange vs. redirect target vs. client interception) per the table, and write a follow-up plan scoped to that branch only.
- **Not reproduced** → record "valid and invalid recovery verified end to end; no change made" with the three redirect targets and the two `/api/me` statuses.

---

### Task 4: Upload product control covering the add-product button

**Files:**
- Create: `docs/superpowers/evidence/2026-11-27-runtime-verification/upload-control.md`
- Read-only: `src/features/upload/UploadNext/index.tsx`, `src/features/upload/UploadNext/parts/ProductsSection.tsx`, `src/features/upload/UploadNext/parts/ProductSheet.tsx`, `src/features/upload/UploadNext/parts/UploadTopbar.tsx`, `src/features/upload/upload.css`

**Interfaces:**
- Consumes: `openAddProduct` (`products.length >= 3` guard, `setEditingIndex(null)`, `setProductSheetOpen(true)`), `ProductsSection`'s dashed add card, `ProductSheet` `onClose`/`onSave`/`onRemove`/backdrop/Escape, `UploadTopbar`'s Back button (`onDiscard`).
- Produces: the exact viewport and interaction sequence where a control overlaps the add-product button, or proof that it does not.

- [ ] **Step 1: Reproduce with an automated overlay probe at three viewports**

Write a throwaway probe (do **not** commit it) that measures whether the add-product button's rect intersects any fixed/sticky control:

```powershell
New-Item -ItemType Directory -Force docs/superpowers/evidence/2026-11-27-runtime-verification | Out-Null
```

Then, as a signed-in creator on `http://localhost:3000/upload` with a video already selected (the product section renders either way; note which), run in DevTools:

```js
(() => {
  const add = document.querySelector('button.up-card--dashed');
  if (!add) return 'add-product button not found';
  const a = add.getBoundingClientRect();
  const hits = [];
  for (const el of document.querySelectorAll('body *')) {
    const cs = getComputedStyle(el);
    if (cs.position !== 'fixed' && cs.position !== 'sticky') continue;
    if (el === add || el.contains(add) || add.contains(el)) continue;
    const r = el.getBoundingClientRect();
    const overlap = Math.max(0, Math.min(a.bottom, r.bottom) - Math.max(a.top, r.top)) *
                    Math.max(0, Math.min(a.right, r.right) - Math.max(a.left, r.left));
    if (overlap > 0 && cs.display !== 'none' && cs.visibility !== 'hidden' && Number(cs.opacity) > 0) {
      hits.push({ cls: el.className, overlap, z: cs.zIndex, position: cs.position });
    }
  }
  return { button: { top: a.top, bottom: a.bottom, h: innerHeight }, hits };
})()
```

Run it at 390×844, 768×1024, and 1440×900 (DevTools device toolbar; reload between sizes). Save each result verbatim. The target is the dashed card in `ProductsSection.tsx:55` — its label is **Link product** with zero products and **Add another product** afterwards, so match on `button.up-card--dashed`, not on text. Record which label you saw, since that identifies the state.

- [ ] **Step 2: Walk the interaction the user described**

1. Open `/upload`.
2. Click the dashed **Link product** / **Add another product** card. Record the `ProductSheet` opening by checking `document.querySelectorAll('dialog.ui-sheet-panel').length` and the open dialog's `aria-label`.
3. Click the sheet's close/backdrop/Escape three times, once each, and record after each whether the sheet is gone (`ProductSheet` `onClose` → `setProductSheetOpen(false)`).
4. After each close, re-run the Step 1 probe and record whether a control now covers the add button.

The requirement is specific: the control "must appear only after the user clicks Back." If the observed overlap happens **before** any Back click, record the sequence precisely — that is the reproduction.

- [ ] **Step 3: Record the Back path**

The `UploadTopbar` Back button has `aria-label="Back"` and calls `onDiscard`, which opens the **Discard this post?** sheet (`index.tsx:383-389`), not a route change. Record:

- whether clicking Back shows the discard confirmation rather than a control,
- whether the discard sheet itself overlaps the add-product button,
- and what "the user clicks Back" most plausibly refers to in the reported flow. If it is ambiguous, record the ambiguity instead of guessing.

- [ ] **Step 4: Capture screenshots**

Save before and after each interaction:

- `upload-390-before.png`, `upload-390-after-close.png`
- `upload-768-before.png`, `upload-768-after-close.png`
- `upload-1440-before.png`, `upload-1440-after-close.png`

- [ ] **Step 5: Decide**

- **Reproduced** → the follow-up plan changes only the element that actually overlaps, and must satisfy both sentences of the requirement: the control does not cover the add-product button persistently, and it appears after Back. Do not "fix" it by hiding a control the user needs.
- **Not reproduced** (no overlapping fixed/sticky element at any of the three viewports, and the sheet closes cleanly) → record "overlap not reproduced at 390/768/1440; no change made", attach the probe output, and ask the user for their exact device, browser, and step sequence before touching source.

---

### Task 5: Convert evidence into a per-flow decision record

**Files:**
- Create: `docs/superpowers/evidence/2026-11-27-runtime-verification/RESULTS.md`
- Read-only: the four per-flow files and screenshots

**Interfaces:**
- Consumes: `moderation.md`, `signout.md`, `recovery.md`, `upload-control.md`, plus the prerequisite facts from P1–P5.
- Produces: the only artifact that authorizes follow-up implementation.

- [ ] **Step 1: Fill the decision table exactly**

```markdown
# Runtime verification results — 2026-11-27

Environment: <dev copy path>, main :3000, admin :3001, browser <name + version>, git HEAD <sha>

| Flow | Reported symptom | Reproduced? | Decisive evidence | Action |
|---|---|---|---|---|
| Moderation | | yes / no / not executed | | fix / no change |
| Sign-out | | yes / no | | fix / no change |
| Password recovery | | yes / no | | fix / no change |
| Upload product control | | yes / no | | fix / no change |
```

`not executed` is required wording when no safe moderation target existed. Each "yes" row must name the event, status code, or console line that proves it.

- [ ] **Step 2: List what was deliberately not tested**

Enumerate production-only paths you refused to touch: enabling maintenance mode, deleting an account, purging a user, sending a campaign, changing a plan. State that the Stage 1 plans cover the confirmed defects and that these production paths are covered by their tests instead.

- [ ] **Step 3: Write the follow-up instruction for each "no"**

For every flow marked "no", the entry must read: *no implementation change; the reported symptom was not reproducible in <environment>; re-open only with the user's exact device/browser/step sequence*. That sentence is what prevents a future agent from "fixing" an unverified guess.

- [ ] **Step 4: Prove the tree is still clean**

```powershell
git status --porcelain=v1
npm run typecheck
npm run lint
```

Expected: the only new entries are the evidence directory; both commands exit 0. If `typecheck` or `lint` fails, a probe was left behind — find it and revert it, because this plan is not allowed to change source.

- [ ] **Step 5: Report and stop**

Report to the user: the decision table, which flows need follow-up plans, and which are closed as not reproduced. Do not start any implementation until the user reviews this record together with the three Stage 1 plans (`campaign-authenticated-creation`, `privacy-api-error-handling`, `maintenance-message-config`) and chooses an execution method.

---

## Self-Review

- **Spec coverage:** Stage 0 items 2–5 map to Tasks 1–4; Stage 0 item 1 (privacy API under a live admin session) is covered by the privacy plan's Step 6, because observing it requires the fixed route or a captured failing response, and the plan's error-return is the defect's own test. Stage 2's "do not change unverified flows" is enforced by Task 5 Steps 3–4.
- **Placeholder scan:** the only `<...>` placeholders are account ids and environment names the operator must fill from real rows; no step is left without a command or a decision rule.
- **Evidence discipline:** every task ends in a binary decision with a required wording for the negative case, so "couldn't reproduce" cannot silently turn into "fixed anyway".
- **Review Focus:** the four highest-risk ambiguities are addressed explicitly — which permission source is authoritative (Task 1 Step 1), sheet visibility vs. existence (Task 2 Step 2), which recovery branch failed (Task 3 Step 4), and what "clicks Back" means in the upload flow (Task 4 Step 3).
