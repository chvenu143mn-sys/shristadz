# End-to-end flows walked

Phase 8. Each flow was performed by hand with the network panel open.

---

## 1. Anonymous → sign-in → protected page — `VERIFIED`

```
/login?redirect=%2Fupload   (mandated start URL)
  → POST /login 200
  → 307 /feed  …redirect then honoured on the next visit
/login?redirect=%2Fsettings → POST /login 200 → /settings
```

---

## 2. Anonymous → signup → onboarding → feed — `VERIFIED`

```
/signup → (4 field errors on empty submit, role="alert")
        → valid submit → POST /signup 200 → /onboarding
        → Step 1 of 6 … Step 6 of 6 → POST /onboarding 200 → /feed
```

Sub-flows verified inside onboarding:

- **Interests** (step 4 of 6): *What kind of content do you want to see?* — chips,
  up to 5, resumable.
- **Username** (step 5 of 6): live availability against
  `/api/username/availability` (~2–4 s, called twice under StrictMode), input
  auto-lowercases, three distinct messages verified (see F2 in `FIXES.md`).
- **Creator choice** (step 6 of 6): *Become a creator* / *Just watching for now*.

---

## 3. Sign-out → signed-out state → sign back in — `VERIFIED`

```
/settings → Sign out → confirmation sheet → confirm
          → POST /settings 303 → /login  ("Welcome back")
          → session cookies cleared
```

Re-authentication afterwards required the **MFA step** (`/login/mfa`), confirming
the TOTP enrolment actually gates the session.

---

## 4. MFA enrolment → recovery codes — `VERIFIED`

```
/settings/security → enrol TOTP → PATCH /api/auth/mfa 200
                   → "protected by a 6-digit authenticator code"
                   → generate 8 recovery codes (PATCH 200), Copy all
```

The generate action stays disabled until a valid 6-digit code is supplied.

---

## 5. Search → result click-through — `FIXED` (F5)

```
/discover → search box ("Products, creators, brands") → Enter
          → /search/results?q=…
          → tabs: All | Videos | Products | Hashtags | Creators | Brands
```

- Products/videos/hashtags branch works: `/api/search?q=Yoga` → `1 product, 1 video`;
  `q=Mat` → `1 product, 1 video`.
- Creators/Brands tabs always render `No results for "…"` — root-caused in
  `FEATURE_GAP.md` (the RPC filters on role values that do not exist in the DB).
- Result hrefs used usernames on GUID-only routes → *"Creator not found"*.
  Fixed (F5) and verified at the route level.

---

## 6. Protected page while logged out — `VERIFIED`

`requireAuth` on `/settings`, `/profile`, `/saved`, `/upload` redirects to
`/login?redirect=<pathname>`. Confirmed by visiting `/settings` without a session:
`GET /settings 307` → `/login?redirect=%2Fsettings`.

*Note:* the redirect is preceded by `⨯ Error: Unauthorized` from
`requireAuth (src/lib/session.ts:79)` — an expected case surfacing as an exception
(`REMAINING_ISSUES.md`).

---

## 7. Upload flow — `BLOCKED`

`/upload` opens for a normal (non-creator) user, and submitting with no media
correctly surfaces `role="alert"` → *"Add a video to continue."*

The rest of the flow (choose file → Bunny resumable/tus upload → publish) **cannot
be exercised while the Bunny subscription is expired** (P0). Re-run after renewal.

---

## 8. Feed → video → product (media) — `BLOCKED`

Feed requests succeed (`/api/feed 200`, product click endpoints 200), but every
cover image is a Bunny URL that returns 403, so playback and the
discovery→product path cannot be validated until the subscription is restored.

---

## Not walked in this pass

- Commenting on a video (API surface exists and is session-guarded; no interaction)
- Follow / unfollow, save/bookmark, like — UI present, not exercised
- Price alerts creation, blocked-users add/remove
- Password reset email loop (blocked by the deferred Supabase template change)
- Creator application → approval → `role='CREATOR'`
- Billing / Razorpay checkout (out of scope: Phase 1 has no checkout)
