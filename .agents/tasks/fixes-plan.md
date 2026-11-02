# Fix Plan — 7 Issues

## 1. Feedback success message
- **File:** `src/app/(main)/settings/feedback/FeedbackClient.tsx` (line 65)
- **Issue:** Message says "If you left contact details in the feedback, we'll reply" but there's no contact field.
- **Fix:** Change to: "We read every message. Thanks for the feedback." — remove the contact details mention.

## 2. Stuck message showing again and again
- **File:** `src/hooks/useStuckDetection.ts` + `src/components/pwa/StuckUserDetector.tsx`
- **Issue:** The stuck prompt shows again after the user clicks "Reload page" (which does window.location.reload()). The `acknowledged` ref is lost on reload.
- **Fix:** Store acknowledgement in sessionStorage so it persists across the reload. Clear it on next real interaction.

## 3. Remove Saved button from bottom nav on mobile
- **File:** `src/components/navigation/BottomNav.tsx` (line 14 in items array)
- **Issue:** "Saved" appears in the bottom nav items list.
- **Fix:** Remove `{ href: "/saved", label: "Saved", icon: Bookmark }` from the mobile `items` array.

## 4. Brand profile 403 error (POST /api/brand/profile)
- **Files:** `src/app/api/brand/profile/route.ts` + `supabase/migrations/202610060001_brand_application.sql`
- **Issue:** The route returns 403, and the brand application says "approved" when it should say "apply". Two problems:
  a. The 403 happens because `user.role !== "BRAND"` — but the profile form should be submittable by any user who is completing their profile after approval. The role check is too strict. Looking at the flow: the user needs to fill the brand profile AFTER their application is approved (APPROVED_HOLDING state). At that point the role might still not be BRAND yet, OR the role check blocks legitimate users.
  b. The brand page shows "Approved" when the user hasn't actually submitted an application yet.
- **Fix for 403:** The `POST /api/brand/profile` route should allow users with role in `USER`, `CREATOR`, or `BRAND` (not just BRAND). The application approval RPC sets the role to BRAND, but there may be a timing issue. Also need to check if the user has an approved application. Let me check the brandState logic more carefully.

Actually, re-reading the flow: when a brand application is APPROVED, the `review_brand_application` RPC sets `u."role" = 'BRAND'`. So the profile form should work for BRAND users. The 403 suggests the user's role is NOT BRAND. This could mean:
- The user hasn't been approved yet (still USER/CREATOR) but somehow reached the profile form
- OR there's a bug in how the view is determined

Looking at the page.tsx: `view = "approved"` is set when `paths.role === "BRAND"`. So if the view is "approved", the role SHOULD be BRAND. But the profile POST still gets 403...

Wait - the issue description says "why it's showing approved when they need to apply". This means the user sees the "approved" view (which shows the brand profile completion form) but when they try to submit the profile, they get 403 because `user.role !== "BRAND"`.

This could happen if: the `get_my_account_paths` RPC returns role=BRAND but the actual session user has a different role (stale data, or the role was changed but the session wasn't refreshed).

Let me look at this more carefully. The most likely scenario: the user's application was approved, the RPC set role=BRAND in the DB, but the `getCurrentUser()` in the API route reads from the session which might be stale.

Actually wait — let me re-read. The issue says "why it's showing approved when they need to apply". This means a user who hasn't applied yet sees "approved". Let me check the `brandState` function again.

Looking at `brandState`: if `role === "BRAND"` and `latest?.status === "APPROVED"`, it returns APPROVED_HOLDING. If `role === "BRAND"` and no application status is APPROVED, it returns LEGACY_HOLDING ("Brand account active").

The page.tsx sets `view = "approved"` when `paths.role === "BRAND"`. So if the user's role is BRAND, they see the "approved" view even if they have no approved application.

The problem is: a user might have role=BRAND (legacy admin-created) but haven't completed their profile yet. They see the profile form, try to submit, and get 403 because... wait, the route checks `user.role !== "BRAND"` and the user IS BRAND. So the 403 shouldn't happen in that case.

Let me reconsider. The error log says `POST /api/brand/profile` returns 403. The only 403 in that route is line 50: `if (user.role !== "BRAND")`. So the user's role is NOT "BRAND". But they're seeing the "approved" view on the brand application page, which only happens when `paths.role === "BRAND"`.

This is a contradiction — unless the `get_my_account_paths` RPC returns a different role than what `getCurrentUser()` / `createClient().auth.getUser()` returns. This could happen if:
1. The session is stale (role was changed after session was created)
2. There's a caching issue

For the brand name duplication (issue #6), I need to check the `submit_brand_application` RPC and see if it validates brand name uniqueness. Looking at the SQL, there's no uniqueness check on brand_name. I need to add that.

## 5. Em dashes — remove completely
- **Files:** All .tsx and .ts files in src/
- **Issue:** User wants all em dashes (—) removed from app content.
- **Fix:** Replace em dashes (—) in user-facing strings with " - " or restructure sentences. This is a large sweep across many files.

## 6. Brand name duplication handling
- **Files:** `supabase/migrations/202610060001_brand_application.sql` + `src/app/api/brand/application/route.ts` + `src/lib/applications.ts`
- **Issue:** If someone applies with a brand name that already exists, there's no check. The `submit_brand_application` RPC doesn't check for duplicate brand names.
- **Fix:** Add a uniqueness check in the RPC and a friendly error message. Or handle it in the API route by checking existing BrandProfile entries first.

## 7. Settings page navigation broken on mobile Safari
- **Files:** `src/app/(main)/settings/page.tsx` + `src/components/navigation/RouteTransition.tsx` + `src/app/layout.tsx`
- **Issue:** When user spends time on a settings subpage and returns to settings, clicking other options doesn't work. The `apple-touch-icon.png` 304 request is a symptom, not the cause — it suggests the page isn't properly interactive. The issue is likely related to the RouteTransition overlay or the PullToRefresh component interfering.
- **Also:** In-app refresh button not working on mobile.

For issue 7, the `apple-touch-icon.png` 304 is just the browser requesting it again — this is normal. The real issue is that settings navigation breaks. Looking at the SettingsClient, it uses `router.push(href)` for navigation. If RouteTransition or PullToRefresh is intercepting or blocking clicks, that could cause the issue.

Actually, looking more carefully: the SettingsClient uses `<button onClick={() => router.push(href)}>`. The RouteTransition intercepts click events for `<a>` tags, not buttons. So that's not the issue.

The PullToRefresh component is not blocked on settings routes (it's only blocked on /feed, /video, /upload, etc.). Settings pages would have pull-to-refresh enabled, which means touch events on the settings page could be captured by PullToRefresh's touch handlers. When the user scrolls and then taps, the touch event might be intercepted.

Let me check if `/settings` is in the BLOCKED_ROUTES for PullToRefresh. Looking at the code: BLOCKED_ROUTES includes `/login`, `/signup`, etc. but NOT `/settings`. So PullToRefresh is active on settings pages, which could interfere with touch interactions.

Also, the settings navigation uses `router.push()` which should work, but if there's a stale state or the router isn't ready, it could fail silently.

For the "in-app refresh button not working" — I need to find what refresh button exists on settings/mobile.

Let me look at the shell.css for any refresh button styling.
