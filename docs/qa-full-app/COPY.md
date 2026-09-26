# Copy & product claims

Phase 17. Every user-facing promise compared with what the backend actually does.

## Claims that are TRUE

| Copy | Backend |
|---|---|
| *"Creator Pro gives you 20 uploads a month"* | `PlanEntitlements.PRO.videoLimit = 20`, enforced by `gateVideoUpload` / `reserve_video_upload` |
| *"20 videos per month"* (`plan-presentation.ts:46`) | same as above |
| *"Full analytics — views, watch-through, and clicks"* | `get_video_analytics` RPC + `canViewAnalytics` gate (403 *Analytics is a Creator Pro feature* on the free tier) |
| *"You have used all {limit} uploads for this month. Upgrade to Pro for more."* | server-side quota |
| *"30-day grace window"* (help + privacy) | `now() + interval '30 days'` in `20260831040000_account_lifecycle_consolidated.sql`, purge in `account-purge.ts` |
| *"Cancel anytime"* | `api/billing/cancel` exists |
| *"Reactivate and your analytics … and upload allowance come straight back"* | analytics ✓, allowance ✓ |

## Claims that are NOT true — `UNRESOLVED`

| Copy | Location | Reality |
|---|---|---|
| **"720p/1080p uploads"** | `plan-presentation.ts:47` | `maxResolution` appears only at presentation sites — **no enforcement anywhere in the upload pipeline** |
| **"Priority review queue"** | `plan-presentation.ts:48` | `priorityModeration` has **zero** backend/DB usage; no migration references it |
| **"Verified creator badge"** | `plan-presentation.ts:51` | rendered from `User.isVerified` (an admin toggle); a **paid** badge does not exist |
| *"Reactivate and your … **priority review** … come straight back"* | `BillingClient.tsx:606` | same gap |
| *"Analytics coming soon" / "Your video analytics dashboard is being prepared."* | `CreatorWorkspaceClient.tsx:227` | **contradicts a shipped feature** — per-video analytics already live at `/settings/media/[id]/analytics` |

Three paid benefits are advertised and do nothing. This is the copy finding that
matters most: users can pay for them.

## Claims that are conditional / hidden

| Copy | Note |
|---|---|
| *"Went from 4 to 20 uploads a month"* | sample testimonial flagged `isSample: true` — UI must keep labelling it as sample |
| *"Two months free when you pay for a year."* | `annualPricePaise: null`, `hasAnnual: false` → hidden by default |
| *"Cancel anytime · UPI AutoPay"* | cancel ✓; UPI AutoPay depends on Razorpay config, not verifiable in code |

## Titles / SEO — `UNRESOLVED`

Root metadata: `Getnayi — Discover. Learn. Shop Confidently.` with template
`%s | Getnayi`. **44 of 62 pages define no page-level title**, so they render the
brand-only template with no page name — confirmed in the status sweep, where
`/discover`, `/categories`, `/hashtags`, `/saved`, `/activity`, `/profile`,
`/settings` all returned the identical bare title while `/trending` correctly
returned `Trending | Getnayi`.

Also: not-found pages return **HTTP 200** with *Creator not found* / *Brand not
found* (soft 404) — see `SECURITY.md` S1.

## Voice consistency — `VERIFIED`

- Error copy is plain and non-blaming: *Invalid email or password.*, *We couldn't
  reach Getnayi. Your data is safe.*, *No results for "…"*.
- Empty states are title + body, monochrome Lucide icon, no illustrations
  (`verify:illustrations` gate enforces this).
- No uppercase labels observed; the single orange accent stays on the primary CTA
  per surface (Sign in / Create account / Post).
- Numbers are not fabricated in the surfaces visited (no fake precision spotted).

## Dead marketing surface — `UNRESOLVED`

`src/app/page.tsx` unconditionally `redirect("/feed")`, so `LandingForm` and
`WaitlistForm` are never rendered, and `POST /api/waitlist` has no live main-app
caller. Either the landing page is deliberately retired or these are orphaned.
