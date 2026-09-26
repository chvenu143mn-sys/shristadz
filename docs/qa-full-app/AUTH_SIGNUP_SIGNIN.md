# Auth — signup, sign-in, session, settings, MFA, sign-out

Phases 2–5. Everything below was driven by hand in a real browser; network and
console were read alongside the DOM.

---

## Phase 2 — signup validation matrix — `VERIFIED`

Route `/signup`. Fields: Name, Email, Password, Confirm password, terms checkbox.

| Case | Result |
|---|---|
| Empty submit | **4** field errors rendered, each `role="alert"`: *Enter your name… / Enter your email address. / Enter your password… / …* plus the terms error — all with `role="alert"` |
| `aria-invalid="true"` | Set on the offending inputs |
| Malformed email | Rejected client-side before any request |
| Password mismatch | *New/Confirm* mismatch rejected client-side, **zero network requests** |
| Valid submit | `POST /signup 200` → `/onboarding` → complete → `/feed` |

Tab order walks the form in visual order; the terms checkbox is reachable and
toggles from the keyboard.

---

## Phase 3 — second signup + onboarding — `VERIFIED`

A full second account was created to re-verify the onboarding fixes (F1/F2):

- `POST /signup 200` → `/onboarding`
- Steps observed in order: `Step 1 of 6` … `Step 6 of 6` → *Just watching for now*
  → `POST /onboarding 200` → `/feed`

---

## Phase 4 — sign-in and `?redirect` — `VERIFIED`

| Scenario | Result |
|---|---|
| `/login?redirect=%2Fsettings`, valid credentials | `POST /login 200` → landed on **`/settings`** — redirect honoured |
| `/login?redirect=%2Fupload` while authenticated | 307 → `/feed` (authenticated visitors never see the login form) |
| Wrong password | Stays on `/login?redirect=%2Fupload`, generic `Invalid email or password.` with `role="alert"` — redirect survives the failure, and the message does not reveal whether the account exists |
| `Create an account` from `/login?redirect=%2Fupload` | Lands on **`/signup`** — the `?redirect` param is dropped → **F4, deferred** (`FIXES.md`) |
| `Sign in` link from `/signup` | `/login` (no param) |

---

## Phase 5 — settings, password change, MFA, sign-out

### Settings inventory — `VERIFIED`

- Every settings row is a real `<button class="st-row">` → keyboard operable.
- Sections: **General** (Notifications, Price alerts, Your videos, Become a creator),
  **Trust and safety** (Privacy, Security, Blocked accounts), **Data and legal**
  (Account data, Download or delete, Legal & policies), plus Help & support and
  Edit profile.
- Top bar has an `aria-label="Back"` button and an `<h1>Settings</h1>`.

### Password change — `VERIFIED`

- Mismatch rejected **client-side only** (*New passwords don't match.*), no network
  call — confirmed by the network panel.
- Strength meter reaches *Strong*.
- The three password inputs have correctly associated labels (implicit `<label>`
  wrapping) and correct `autocomplete` tokens.

### MFA (TOTP) — `VERIFIED` end-to-end

1. Enrolment surfaced a real secret and accepted a real TOTP code → `PATCH /api/auth/mfa 200`.
2. UI then reads *"Your account is protected by a 6-digit authenticator code."*
3. **Recovery codes**: 8 codes issued via `PATCH 200`, with a *Copy all* action.
4. The *Generate* button is `disabled` (`opacity: 0.45`) until a 6-digit code is
   entered — a correct affordance, **not** a dead button (a `.click()` on a disabled
   button is a silent no-op, which is easy to mis-report).

Consequence for the rest of the audit: this account now requires `/login/mfa`.

### Sign-out — `VERIFIED`

1. Clicking **Sign out** opens a confirmation sheet:
   *Sign out? — You'll need to sign back in to use Getnayi.* with *Cancel* / *Sign out*.
2. Confirming issues `POST /settings 303` (server action) → browser lands on
   **`/login`** ("Welcome back"), sheet closed, session cookies cleared.

**A transient was observed during this test and root-caused**: while the sheet was
open, `AppBoot` painted its full-screen *"We couldn't load your account"* overlay.
Network proof: `GET failed /api/flow/state?path=%2Fsettings` — the boot read itself
had failed its 6 s timeout. It was **not** a logout defect (logout worked: `POST 303`).
Fixed as **F6** (`FIXES.md`).

### Stale alert observation — `MINOR`

An `role="alert"` message (*New passwords don't match.*) remained in the DOM after
the user moved on to the MFA section. It is not visible once the section changes,
but it is still announced if the user re-enters that region. Worth clearing errors
on section change.

---

## Deferred — email verification template

**Status: DEFERRED — REQUIRES FUTURE SUPABASE EMAIL TEMPLATE CHANGE**

The Supabase `verify-email` template must switch from `{{ .ConfirmationURL }}` to
`{{ .Token }}` before the code-email path can work. This is a dashboard change the
owner performs manually.

**No claim is made anywhere in this audit that code-email behaviour is fixed.**
