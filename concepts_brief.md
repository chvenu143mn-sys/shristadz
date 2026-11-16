# Video-First Product Discovery PWA (working title: "Deals Video")

- **Author:** chvenu143mn-sys
- **Date:** 2026-11-16

## Overview

A new, standalone, installable web app (PWA) where shoppers discover products through short videos that blend shopping and entertainment. Creators publish product videos. The platform makes money two ways: (1) an admin-curated "Deals hub" of external affiliate links, and (2) paid sponsored placements/banners that brands pay the team to post for a fee. Shoppers are the primary audience; creators are the content supply. It is a greenfield product — a separate new codebase, not an extension of the existing Getnayi app in this workspace.

This brief is the output of a seven-lens Goldfish brainstorm. It records what the concept must define before it is buildable, the risks reviewers flagged, and the decisions that need to be made next.

## Analysis

Seven reviewers (design, codebase-details, zoom-out, comprehension, implementation-readiness, structural, inventive-catalyst) independently stress-tested the concept. No reviewer said the idea is wrong. Every reviewer said the concept is **not yet buildable as written** because it defines a category, not a product. The findings cluster into five themes.

### 1. The biggest objection: this is a rebuild of a product that already exists in this org

The zoom-out reviewer's central finding: the Getnayi codebase in this workspace already contains nearly every load-bearing element of this concept — a short-video feed with in-video product surfaces (ProductDock/ProductSheet), a full Deals subsystem with lifecycle states (draft → pending review → active → expired/archived), coupon codes, discount fields, view/tap tracking and a store link allowlist, admin consoles for deals and catalog, and full PWA install/push infrastructure. "Video-first product discovery + admin-curated deals + installable PWA" describes what is already built here.

**Counter-argument considered:** greenfield is clean, avoids legacy debt, and the user explicitly wants a separate new codebase. **The reviewers' challenge:** duplicating auth, video transcode/delivery, moderation, rate limiting, consent/compliance, and PWA from scratch is the single largest cost in the concept. The user's "separate new codebase" choice survives only if the concept names the *one wedge* that justifies a second build. Reviewers offered two defensible paths:
- **Fork-and-reuse:** copy the proven shared modules (feed, deals, video pipeline, auth, PWA) from Getnayi as the seed of the new product — a new codebase that does not re-invent the hard parts.
- **Niche wedge:** name the specific segment or use-case the incumbents (TikTok Shop, LTK, ShopMy, Slickdeals, Rakuten) do not serve, and make that the reason for the new build.

Without one of these, the zoom-out reviewer's verdict stands: it is "a second skin over the same body with no new user value."

### 2. The concept must be defined before it can be built (definition blockers)

Five reviewers independently flagged the same missing definitions. These are blockers, not polish:

- **What is a "deal"?** (comprehension, structural) Is it a discount with a reference price, a coupon code, a price drop, or any curated product link? The entire revenue model hangs on this boundary. The brief must define a deal minimally: a product with a current price, a reference/regular price, a discount threshold, a validity window, and an external destination — plus what is excluded (services? digital goods? subscriptions?).
- **What is the MVP surface?** (implementation-readiness) Which routes ship first: feed, video detail, deals hub, creator upload, admin console, onboarding, search? The concept names no v0.1 feature list and no non-goals.
- **How do creators earn?** (comprehension, structural, implementation-readiness) The concept says creators publish the videos that power the platform, but monetization is described entirely as admin-side. Either creators share in revenue (commission, attribution model, rate) or "creators are unpaid in Phase 1" must be an explicit decision. An unpaid supply side is an unresolved contradiction — it needs a stated answer, either way.
- **Where does sponsored end and curated begin?** (comprehension, structural) Is a sponsored placement a slot inside the deals hub, a separate in-feed unit, or a banner elsewhere? Can an item be both curated and sponsored? What is labeled? The two revenue streams must be distinct, addressable inventories with explicit overlap and labeling rules — otherwise trust (organic vs paid) is undefined and disclosure is impossible.
- **What is "discovery," concretely?** (comprehension) An infinite algorithmic feed? categories? search? editorial shelves? And what is the minimum interaction set (like, save, follow, share, comment) and the minimal event that counts as "discovery" (watch to X%? tap a product? save it?).

### 3. The money does not obviously close (economics blockers)

The design critic found the two unbounded costs — video delivery and storage — are unmodeled, and the only named revenue is low-margin relative to them:

- **Video delivery dominates.** At a typical 720–1080p short-video feed (1–2 Mbps per stream, 10–20 min watched per active user), delivery cost lands at roughly **$0.55–$1.80 per active user per month**. At 50k active users that is $27k–90k/month recurring. Banners ($1–5 CPM) and affiliate commissions (2–10% of item price) are typically an order of magnitude below that for a new audience. The brief needs a unit-economics table and a revenue-per-user vs infrastructure-per-user crossover target. The default answer "banners will pay for it" was rejected.
- **No scale target exists.** No MAU/DAU, no per-endpoint QPS envelope, no hot-video spike plan. The feed must be edge-cached JSON; playback must never touch origin or the database.
- **Storage grows forever.** Original + renditions are ~3–5× source size. Need a retention policy (tier to cold storage or archive/delete after a window).
- **Counting events in Postgres will sink it.** Plays/likes/clicks must go to a cheap append-only analytics stream; only debounced aggregates live in the transactional store.

### 4. Cold start: both sides of the marketplace are empty on day one

The zoom-out reviewer: shoppers come for creators and deals; creators come for shoppers and money. A greenfield web-only PWA has zero distribution. The concept names no supply-side strategy: who the first 50–100 creators are, why they would post here instead of TikTok Shop/LTK/ShopMy, or how deals are sourced before traffic exists. **Proposed inversion:** launch as the admin-curated deals/discovery site first (supply is your own curation), earn traffic and trust, then layer creator video on top once there is an audience to offer creators.

### 5. Architecture and safety decisions that must be made early

- **Video pipeline** (codebase-details, implementation-readiness): direct-to-storage upload (tus-style resumable), a durable transcode state machine (pending → processing → ready → failed), HLS with a fixed rendition ladder, signed/expiring URLs. Use a managed video vendor rather than self-hosting HLS packaging. Decide upload-only v1 vs in-browser recording (recording is materially harder; recommend upload-only).
- **Affiliate tracking** (codebase-details, design): a click-redirect endpoint (`/r/{dealId}`) with async logging, an attribution model (cookie lifetime, conversion window, first vs last click), bot filtering, and — critically — **open-redirect protections** (scheme allowlist, URL validation at write time). The redirector should live at the edge, not in app code.
- **Admin control plane** (codebase-details, design, structural): a separate, permission-gated admin surface with MFA, audit logging of every write, RPC/service-role writes (never direct table writes), scheduled publish/expire with timezone correctness, and status filtering so drafts are never public.
- **Sponsorship machinery** (structural): paid placements imply advertiser onboarding, booking/calendar, billing, reporting. Either scope a minimal manual booking record or explicitly defer it; never fold payments into content entities.
- **Moderation and bot defense** (implementation-readiness, design, codebase-details): UGC video needs an async moderation pipeline, per-account upload rate limits, report/takedown tooling, and a bot-defense budget (edge WAF/Turnstile-class). Not optional for a storefront with any brands in the building.
- **PWA is a discipline, not a toggle** (codebase-details, design): manifest with screenshots, service worker with a versioned cache policy and update strategy, HTTPS, iOS quirks (no push, two-step opt-in, install friction — so design re-engagement channels that are not push-first). A web-only PWA is a ceiling on engagement; plan email/WhatsApp-style fallbacks.
- **Disclosure and compliance** (comprehension, zoom-out, structural): affiliate disclosure (FTC), sponsored labeling, creator content license, and consent/analytics tooling must be in the schema and UI from day one — retrofitting is expensive.

### Inventive patterns the reviewers pointed at

- **Self-service + dynamics for curation:** automate deal vetting (link validity, price sanity, fraud scoring) and let the admin audit exceptions only, instead of being a manual bottleneck. Freshness sweeps retire dead deals without human timers.
- **Orthogonal sponsorship:** keep organic ranking computed from organic-only data so trust cannot be bought; label sponsored surfaces clearly and give users a "hide sponsored" control.
- **Preliminary action / intermediary bridge:** preload the merchant destination so the outbound click is instant; one unified outbound handoff carries purchase context and keeps attribution intact. The exit should feel frictionless, not like a leak.
- **Segmentation:** separate the entertainment-first feed from shoppable moments; adapt ranking to session state (browsing vs engaged) rather than optimizing one at the expense of the other.

## Resolved Decisions (post-review, 2026-11-16)

These answers were given by the author after the seven-lens review and are the locked inputs for the next phase:

1. **Wedge:** Pure greenfield — full independence from Getnayi code. Cost of duplication accepted by the author. (Counter-challenge stands: the build must still name what makes it worth it; the author's decision is recorded, and the cost is acknowledged in the economics section.)
2. **Deal definition:** A deal = a product with a current price, a reference/regular price, a discount threshold (≥10% off), a validity window, and an external merchant destination. Coupon codes are optional extras, not required.
3. **MVP surface (v0.1):** Feed, video detail, deals hub, creator upload, auth, minimal admin (add/manage deals), search, and basic creator profiles. Interactions: like, save, share, follow, and comments (all five in v0.1). Non-goals for v0.1: DMs, social graph, in-app checkout, recommendation algorithms, creator payouts, sponsored video content.
4. **Creator compensation:** The platform does NOT pay creators and does NOT issue affiliate links. Creators bring their own affiliate memberships (Meesho, Flipkart, Amazon, etc.) and earn directly from those programs. The platform provides the discovery surface and redirects viewers to the creator's link. **Merchant allowlist:** only major e-commerce sites are accepted initially; creators can request other merchants (e.g., Shopify stores) for review before attaching their link to videos. No payout rails in v0.1.
5. **Sponsored vs curated:** Hub sponsorship only — brands pay to feature their deals inside the Deals hub. No sponsored video content, no in-feed sponsored units, no banners outside the hub in v0.1. Sponsored hub features are labeled as such.
6. **Scale target:** 200k MAU (~20–40k DAU) within year one. This is the base for the unit-economics table and QPS envelopes. This scale requires edge caching, an analytics-stream split, and a hard video cost model from day one.
7. **Discovery loop & success event:** Primary surface is a full-screen vertical swipe feed with autoplay. Tapping a product opens a bottom sheet (with an option to view the full product page) on mobile PWA/browser; desktop (Windows) uses a persistent rail. **North-star success metric: product opens** (sheet or full page). Outbound affiliate click is a separate, downstream event — tracked, but not the definition of discovery. Watch-to-50%, like, save, and comment are engagement signals, not the success metric.
8. **Wedge & positioning:** **Creator-first economics** — the platform's pitch to creators is simple: keep 100% of your own affiliate commissions and build your own audience; we take no cut, and we give you the discovery surface. This is the answer to "why build at all" (the greenfield challenge) and the differentiation against TikTok Shop/LTK/ShopMy, which take a share. **Launch market: India-first** — accepted merchants at launch are Meesho, Flipkart, and Amazon India; other merchants are gated behind a review-request flow. Architected so merchant allowlists and currencies are pluggable for other regions later (but no multi-currency work in v0.1).
9. **Tech stack & repo layout:** **Next.js + TypeScript + Tailwind, Supabase Postgres + Auth, Vercel** (the org's proven stack, recreated fresh for this codebase). **Video: Bunny Stream** (managed upload/transcode/HLS; cheap egress; proven in this org's adjacent stack). **Repo layout: two Vercel projects** — public app and a separate admin app (mirroring the Getnayi `apps/admin` pattern, with a service-role client confined to admin server code). Known cost accepted: two projects double the Vercel deploy-quota burn per push — a deployment-drift check and cron-plan gate are required from day one (per the design-critic F12 finding). Unique data models and schema for the new product; no shared code with Getnayi.
10. **Creator onboarding (locked):**
    - **Application:** native in-app form (no third-party form), collecting creator info, the affiliate source/program (Meesho/Flipkart/Amazon), and merchant details. Data writes to a `creator_applications` table (RLS-protected) feeding the admin approval queue.
    - **Gate:** admin approves or rejects with a note; only approved creators can publish. No payout rails (creators earn from their own external programs).
    - **Shopper UX:** no account gate — guests browse and watch instantly; an account is only needed to like/save/follow/comment/upload.
    - **Creator discovery (how people learn it exists):** a persistent "Become a creator" CTA in profile/settings plus a limited-time in-feed banner. Pre-launch supply: hybrid recruiting — manual outreach to 20–30 handpicked creators already running affiliate programs (Meesho/Flipkart/Amazon), plus social posts (Instagram/YouTube/Telegram/WhatsApp groups) opening the application pipeline.
    - **Moderation policy (locked):**
    - **Content screening:** pre-publish review — every video is reviewed by an admin before it goes public.
    - **Reports:** viewers can report videos and can also report brands/merchants. Takedown and enforcement are admin-only; reports feed an admin queue.
    - **Merchant protections:** the accepted-merchant allowlist (Meesho/Flipkart/Amazon India) gates links; other merchants require a review-request flow. Banned-merchant list applies even to approved creators.
    - **Upload abuse:** per-account rate limits on uploads.
11. **Deals hub UX (locked):**
    - **Placement:** a dedicated Deals hub page in the bottom nav (Feed, Search, Deals hub, Saved, Profile).
    - **Deal card (full + actions):** image, title, current price with strikethrough reference price, discount % badge, validity countdown, merchant name, a heart (save), and a "View deal" button. Card tap opens the deal details (product sheet/page) — consistent with the "product opens" north star.
    - **Sponsored display:** a top carousel strip labeled "Sponsored deals", separate from the organic list; each sponsored card carries a persistent "Sponsored" badge.
12. **Product surfaces (locked):**
    - **Bottom sheet (on video product tap):** minimal — product image, name, price, merchant, and a primary "View deal →" outbound CTA (all details live on the full page).
    - **Full product page:** complete details (description, seller/merchant info, validity/expiry, save, share, prominent "Go to merchant →" CTA) plus a "More deals" strip showing other deals from the same merchant or category.
13. **Feed recommendation (locked, overrides earlier 'no algorithms in v0.1' non-goal):**
    - **Signals:** behavioral only (watch, like, save, follow, search) + diversity rules — always mix in recent videos and different categories so the feed never feels repeated or boring.
    - **Engine:** rules-based scoring in v0.1 (category affinity, creator follows, recency, diversity penalty for repeats; simple query, no ML model), with the data model designed so a proper ML recommendation engine can be dropped in later without schema changes.
14. **Search & browse (locked):**
    - **Search:** unified — one query box searching videos, products/deals, and creators, with results grouped by type. The search screen also shows category chips for quick browse (Electronics, Beauty, Home, Fashion, etc.).
    - **Filters & sorting:** on both the Deals hub and search results — by category, merchant (Meesho/Flipkart/Amazon), discount threshold (e.g., ≥30%), and sorting by newest / biggest discount / ending soon.
15. **Saved & profile (locked):**
    - **Saved:** two tabs — Saved deals (compact card with expiry info) and Saved videos (grid that opens playback).
    - **Profile:** a single adaptive profile component — shopper view shows avatar, name, follower/following stats, saved items, liked videos, settings entry; creator view adds their uploaded videos, follower count, total views, and a "Become a creator" state until approved.
16. **Follow & creator profile (locked):**
    - **Follow effect:** following a creator adds their new videos to a "Following" feed tab alongside "For You". No notifications in v0.1.
    - **Creator public profile:** avatar, name, bio, follower count, total views, uploaded videos (grid), and a Follow button. Creators do NOT have deals on their profile — **the Deals hub is admin-only**; creators post videos with their own affiliate links, they never post deals.
17. **Comments (locked):**
    - Who can comment: signed-in users (guests see comments but cannot post). Flat, newest-first, no nested threads or likes in v0.1.
    - Moderation: comments publish instantly; a comment can be removed by the video's creator and by admins. Viewer reports of comments feed the admin queue (same report flow as videos/brands).
18. **Report flow (locked):**
    - **Reasons:** Spam/irrelevant, Misleading product or deal, Inappropriate/ineligible content, Copyright violation, Broken link (so creators can be notified to fix dead affiliate links), plus a Brand/merchant issue reason — with a limited free-text field alongside the chosen reason.
    - **Handling:** auto-hide threshold — content with 3+ distinct reports within a short window is auto-hidden pending admin review. Admins make the final decision (keep, remove, suspend creator). Everything else lands in the admin queue.
19. **Empty/loading/error states (locked):**
    - Standard three states on every screen (monochrome icons + short title + body text, no custom illustrations) with retry buttons on errors.
    - Skeleton shimmer loading pattern for the feed and hub grids.
    - A top banner for soft errors (e.g., "Checking for new videos failed — pull to refresh").
20. **Notifications (locked):**
    - Channels: in-app notifications (bell) + web push.
    - Push events only: new video from a followed creator, and a saved deal expiring within 24h. All other events (comment replies, reports resolved) are in-app only.
    - iOS PWA push limitations accepted (two-step opt-in, no background sync); web push uses VAPID.
21. **Data model outline (approved):**
    - `users` — auth, role (shopper/creator/admin), profile, status
    - `creator_applications` — affiliate source, merchant details, status + admin note
    - `merchants` — accepted-merchant allowlist + review-request status
    - `videos` — creator FK, title, description, merchant FK, affiliate_url (creator's own), status (pending_review/live/removed), media metadata, counts
    - `deals` — admin-created: title, image, current/reference price, discount_pct, merchant FK, validity window, status, sponsored flag + sponsorship metadata
    - `video_deal_links` — join table (videos ↔ deals)
    - `saves`, `follows`, `comments`, `reports`, `notifications` — engagement/social/abuse tables
    - `click_events` / `analytics_events` — append-only event stream (views, product opens, outbound clicks) — NOT in the transactional store
    - `audit_log` — admin actions
    - `sponsorships` — sponsor, slot, fee, start/end, status
22. **Auth (locked):**
    - Methods: email/password + Google OAuth (Supabase Auth). Guests can browse and watch without an account; account needed to like/save/follow/comment/upload.
    - Account model: a single account type for everyone, with a role field (shopper/creator/admin). A shopper becomes a creator by applying; admin approval flips the role.
23. **Currency & language (locked):**
    - Currency: INR (₹) only, Indian number format (e.g., ₹1,499). No multi-currency work in v0.1.
    - Language: English UI only in v0.1. Hindi/regional localisation is a later phase.
24. **Deal lifecycle (locked):**
    - Expiry mechanism: a daily cron flips LIVE → EXPIRED when validity passes; expired deals disappear from the hub. Archive keeps history for admin reporting.
    - Expiry UX: deal cards show a live countdown. Users who saved a deal get an in-app + push notice 24h before expiry (per notifications). Saved expired deals show an "Expired" state with details still readable.
25. **Admin console (locked):**
    - Sections: Dashboard (stats), Deals (CRUD + status), Creator applications (approve/reject), Moderation queue (videos, comments, reports), Sponsorships (book slots), Merchant allowlist (review requests).
    - Security: separate admin app with its own login (two-project layout), MFA (TOTP) + idle timeout, non-admins bounced. All admin actions audit-logged; writes via server-side RPC/service-role only — never direct table writes from the admin client.
26. **Admin roles (locked):** a single admin account in v0.1, with all sections available; no role hierarchy. (A curator role can be added later if the team grows.)
27. **Analytics & events (locked):**
    - Events: video_view (with reach %), product_open (north star), outbound_click, save, like, follow, comment, search, category_view, deal_view, push_received/opened, plus supply funnel: creator_application_submitted, creator_approved, first_video_uploaded. Append-only stream, separate from transactional store.
    - Reporting: admin dashboard with DAU, views, product opens, outbound clicks, save rate, creator pipeline funnel, sponsor performance (impressions/clicks/spend), plus CSV export. Lightweight charting in the admin app.
28. **Affiliate click routing (locked):**
    - All outbound links route through a redirect endpoint (`/r/{id}`): logs the click asynchronously (batched), then 302s to the merchant URL. Edge-served, not in app code.
    - Open-redirect guard: URL scheme allowlist (https only; reject javascript:/data:) plus merchant validation at write time — only approved merchants' URLs are accepted. The final resolved target is audit-logged.
29. **Attribution & conversion stance (locked):**
    - **No conversion tracking.** The platform does not guarantee sales and has no access to any e-commerce platform's purchase data. There is no in-app checkout. Therefore: clicks (via the redirect endpoint) are the ONLY outcome metric.
    - Attribution: no cookie-based purchase attribution is built — reporting counts clicks and impressions (product opens, deal views, outbound clicks) only. This is the honest ceiling of what the platform can measure, and it is the data shown to sponsors (impressions/clicks/spend) and to creators (views/opens).
    - Sales outcomes remain entirely the merchant's/creator's own affiliate-program data; the platform never claims conversion credit.
30. **Cron/background jobs (locked):**
    - Deal expiry sweep: LIVE → EXPIRED (daily).
    - Pre-expiry alert scan: notify users who saved a deal 24h before expiry (daily).
    - Link-health check: scheduled HEAD requests to live deal URLs to catch dead affiliate links, with admin alerts.
    - Creator-pipeline reminders: notify creators whose applications have been pending >7 days.
    - Daily cleanup/archival of stale rows.
    - Cron-plan gate: `vercel.json` must reflect the current Vercel plan (Hobby: each cron ≤ once/day) with a verify step enforced in CI.
31. **Branding & site architecture (locked):**
    - Brand name: **Getnayi** (retained for the new product; the old build is not reused — zero shared code).
    - **Marketing site** on the root domain (`getnayi.com`): public landing with app details, screenshots, and install instructions (images for iOS/Android add-to-home-screen), plus a "Open in browser" link to the app subdomain.
    - **PWA** on the `app.getnayi.com` subdomain: the actual product. Install prompt opens from either site.
    - Flag: the legacy Getnayi build currently occupies `getnayi.com`; replacing it with the new product (or repurposing the domain) is a launch-time decision that must be planned before go-live.
32. **Security & abuse (locked):**
    - Row-Level Security on every table: public read for live deals/videos; owner-only writes for creators; service-role confined to admin server code.
    - Per-IP and per-account rate limits on uploads, interactions, and the redirect endpoint.
    - Anti-bot (Cloudflare Turnstile-class) on auth and report forms.
    - Open-redirect guard (already locked in #28). All admin writes via RPC with audit log. Secrets: `.env.local` gitignored, secret-scan CI from day one.
33. **Testing & QA gates (locked):**
    - Mandatory before merge/deploy: typecheck + lint + unit tests + visual screenshot baselines (desktop + mobile) on any rendering change + production build in CI.
    - Visual baselines are the authoritative rendering gate and are run locally (hosted runners cannot reproduce local pixels); never update baselines to silence an unintended diff.
34. **Deployment & environments (locked):**
    - Vercel auto-deploys previews per branch/PR + a protected production branch (`main` → `app.getnayi.com`). No staging stage in v0.1 (previews + production; staging can be added later).
    - Drift check: a `verify:deploys`-style script compares the latest production deployment's commit to `origin/main` and names undeployed commits; run manually after every push that must be live. Two projects double deploy-quota burn — keep Vercel plan and cron plan in sync (verify:crons gate).
35. **Observability (locked):**
    - Structured logs with request correlation IDs across API routes, the video pipeline, and the redirect endpoint; error tracking.
    - Alerts on: transcode stalls, redirect endpoint errors, cron failures, and spend/usage thresholds (video egress, storage).
    - An admin status page: error rates, transcode queue depth, click volume, and key usage counts.
36. **Legal & compliance (locked):**
    - Pages: Privacy Policy, Terms of Service, Cookie Policy, Creator Terms (content license, merchant allowlist rules) — linked in footer and during account creation.
    - Disclosures: affiliate/sponsored disclosure statements visible on deal cards and the sponsored carousel; a consent banner for analytics cookies.
    - **Explicit signup checkbox** covering the platform boundary: Getnayi is a video discovery platform — NOT a seller, marketplace, or payment provider; all purchases occur on third-party merchant sites under their terms; Getnayi does not handle payments, refunds, delivery, or disputes.
    - **Outbound-link warning** at click time: a caution screen/notice before leaving for the merchant, restating the same non-responsibility for anything purchase-related.
    - Note recorded: disclaimers set expectations but do not erase all regulatory obligations (Consumer Protection Act 2019 / e-commerce rules; IT Act intermediary due diligence). Keep wording narrow (what we are not) rather than an absolute waiver.
    - **Publisher-of-deals position:** deals are posted by the admin (Getnayi) personally, so Getnayi is the *publisher* of deal content — the intermediary shield does not protect the deals it publishes. The platform is directly responsible for the truthfulness of posted deals (real reference prices, accurate discounts) and should take down wrong deals quickly. Sponsored placements sold via the banner are advertising services: visible "Sponsored" labeling is required (locked), and a written B2B sponsor agreement (fee, slot duration, content rules, no liability for merchant-side issues) should be in place before taking money. Purchase outcomes remain solely the merchant's responsibility.
37. **Support & contact (locked):**
    - Contact email (support@getnayi.com) in footer and settings + "Report a problem" link in settings (opens mail client).
    - Public FAQ/help page: install instructions, creator application, how deals work, platform boundary/non-responsibility.
38. **Launch KPIs (locked):**
    - Primary (north star): product opens per active user.
    - Secondary: DAU/MAU retention, video views, outbound clicks, save rate, creator pipeline (applications → approved → first upload).
    - Supply & sponsor health: weekly active creators, videos uploaded per approved creator, sponsor-fill rate (slots booked / slots available).
39. **PWA offline behavior (locked):** minimal offline state — cached app shell renders, with a clear "You're offline — check your connection" screen; no cached video playback in v0.1. (No offline video caching; saved-deal browsing offline is deferred.)
40. **Legal risk-reduction checklist (added 2026-11-16):**
    - Incorporate (Pvt Ltd / LLP) to separate personal assets from the business.
    - Keep "not the seller" literally true: no checkout, payments, escrow, or delivery promises.
    - Publish only truthful deals: real reference prices, accurate discounts, valid expiry; prompt takedown of wrong deals.
    - Label all paid content ("Sponsored") and disclose affiliate links; consent banner for analytics.
    - Written sponsor agreement before any fee: duration, fee, content rules, sponsor responsibility for merchant-side claims.
    - Live grievance path: a support email that is answered, with documented response time.
    - DPDP Act basics: privacy policy, consent, data minimization, deletion requests.
    - Creator terms granting display license; copyright takedown process; merchant allowlist.
    - Audit trail of admin actions and deal history as the defense record.
    - Re-review before any new money feature (payouts, subscriptions, in-app purchases).
    - Note: orientation only — obtain Indian legal counsel review before launch.
41. **Creator upload flow (locked):**
    - Upload-only in v0.1 (no in-browser recording). Upload screen includes tips and a "how to make a good video" / guidelines section.
    - Technical link validation: the affiliate URL must match an approved merchant domain (allowlist), checked server-side at submit; mismatch is rejected with an error.
    - Declaration checkbox (saved with the submission): "I confirm this video is accurate, I have the rights to it, and the link is genuine and goes to the selected merchant."
    - After submit: video enters pre-publish review (admin queue). The creator sees a status screen (pending/approved/rejected + reason).
42. **Trust & credibility (locked):**
    - Visible real signals everywhere: view/like/save counts, creator follower counts, "days remaining" on deal cards, and "Admin verified" marks on deals that pass admin review.
    - Transparency: merchant name on every deal/video, exact price breakdown (current vs reference), and when the deal was added.
    - A public "How Getnayi works" page explaining the platform boundary (we don't sell; merchants handle purchases).
    - Creator credibility: a Verified badge for admin-approved creators, plus their real history (X videos / Y views) visible on profiles.
43. **Storage retention (locked):**
    - Videos with no views in 90 days move to cold storage (cheap tier); originals + renditions are deleted after 12 months.
    - Creator-facing disclaimer + reminder of this policy at upload time (and in Creator Terms), so creators know their videos are archived/deleted on this schedule.
44. **Creator insights (locked):**
    - A dedicated Insights view for creators: per-video analytics and total analytics (views, product opens, outbound clicks, saves, likes) with simple charts.
    - A weekly in-app summary notification telling creators how their videos performed.
45. **Deal vetting (locked):**
    - Deals are created ONLY by the admin — no other role can post deals.
    - Auto-checks at deal creation act as admin helpers: URL must be an approved merchant domain, reference price must exceed current price (real discount), expiry must be in the future, and duplicate detection (same merchant + product). The admin reviews and publishes.
    - Merchant allowlist is managed by the admin in a separate section of the admin app: admin can add approved merchant domains (which then become valid for deals and for creators' video links).
46. **Product scope (locked):** physical consumer goods only in v0.1 (fashion, electronics, beauty, home, etc.). Digital goods, services, and subscriptions are out of scope.
47. **Re-engagement channels (locked):**
    - Email: deal alerts and a weekly digest (opt-in at signup/settings).
    - WhatsApp share: in-app share of deals/videos to WhatsApp as a first-class action (India context), alongside the OS share sheet.
    - These complement (not replace) web push for re-engagement.
48. **SEO & public deal pages (locked):**
    - Deal pages are public and indexable (e.g., getnayi.com/deals/...): open to search engines and non-logged-in visitors — the primary free acquisition channel before an audience exists.
    - Public deal pages route through the same redirect endpoint (`/r/` with allowlist guard) — no new security surface.
    - Requirements: proper title/canonical metadata, fast server-rendered/static pages, shareable.
49. **Admin analytics & logging (locked):**
    - Per-deal analytics and total deals analytics in the admin app (views, product opens, clicks, saves, and sponsorship performance where applicable).
    - Every admin action is logged (audit log): deal create/edit/publish/expire, approvals/rejections, moderation actions, sponsorship bookings, and allowlist changes — with actor, timestamp, and before/after state where relevant.
50. **Marketing site (locked):**
    - Minimal landing: hero + install CTA + app-style screenshots + footer with legal links. Public SEO deal pages are separate from this landing.
    - Install instructions: both — a short inline install block on the home page linking to a dedicated /install page with step-by-step image guides for Android, iOS Safari, and desktop.
51. **Admin screens (locked):**
    - Deal form: title, image upload, merchant (allowlist dropdown), affiliate URL (validated), current price, reference price, auto-calculated discount, validity start/end, category, sponsored flag (with sponsor name + fee + period when enabled), status. Full form, with sponsorship fields conditional on the sponsored flag.
    - Moderation queue: five tabs — Pending videos, Reported videos, Reported comments, Reported brands, Auto-hidden. Each item shows content, reporter details (for reports), and Approve/Reject/Remove actions with a reason.
    - Sponsorships: a section with bookings (sponsor name/contact, deal or slot, start/end, fee, status) and an overview/calendar of active bookings. No invoice generation in v0.1.
52. **App UX details (locked):**
    - Settings: profile (name, avatar, bio), notification toggles per event (push/in-app), video quality (Wi-Fi high-quality toggle + mobile-data warning per locked spec), privacy & legal links, email digest toggle, delete account, log out — plus a highlighted "Become a creator" CTA when not yet a creator.
    - Empty states: friendly messaging + refresh button (e.g., feed: "No videos yet — check back soon" with refresh; saved: "Saved items will appear here").
    - Notifications UI: a bell icon in the header opening a notifications page — in-app list, unread count badge, grouped by type, mark-all-read.53. **Creator workspace (locked):**
    - Upload: both a prominent "+" upload button in the bottom nav (visible only to approved creators) and an upload entry on the creator's profile page.
    - Creator Studio: a dedicated area reached from the creator's profile with tabs — My Videos (list + status), Insights (per-video + total analytics), and Pending review (submitted videos awaiting admin approval). Application status shown there too when not yet approved.
54. **Deletion & interaction mechanics (locked):**
    - Deletion: shoppers can delete their own account (permanent, after confirmation). Creators can delete their own account and their own videos — video deletion is **soft** (hidden from public immediately; record + file retained per the storage-retention policy and for audit/dispute evidence). Admins can delete/expire anything, all audit-logged. Comments: users can delete their own comments (hard delete); the video's creator and admins can also remove comments.
    - Like/unlike, save/unsave: standard toggle (tap again to undo). Double-tap on a video also likes it. Share opens the OS share sheet with WhatsApp as a first-class option.
    - Sign-in gate for actions: guests see counts but cannot like/save/comment — a gentle "Sign in to like" prompt appears instead.
55. **Video deletion: two-stage (locked):**
    - Stage 1 — soft delete (default): video hidden from all public surfaces instantly; shown as "deleted" in creator Studio; record + file retained per the storage-retention policy. Admin can restore accidental deletes.
    - Stage 2 — permanent delete (explicit): the creator can choose "Delete permanently" on a deleted video — triggers a hard delete of the record AND file (after confirmation; no undo). Only a minimal deletion record (video id, timestamp) is kept for the audit log. This honors genuine permanent-deletion requests.
56. **Final minutiae (locked):**
    - Creator rejection → re-apply: rejected creators see the reason and may edit and re-submit (rejection is not a dead end).
    - Account deletion cascade: deleting an account soft-deletes all the creator's videos automatically (per the two-stage policy); their comments/likes stay but are anonymized (author link removed).
    - Suspension semantics: admin suspension blocks uploads, hides existing videos, and shows a suspension status on the creator's profile.
    - Adaptive navigation: bottom nav (Feed/Search/Deals/Saved/Profile) on mobile; same items migrate to a side nav on desktop (≥1024px).
    - Pagination: feed and hub use windowed infinite scroll (next-page fetch on scroll); deal grids paginate the same way.
    - Categories locked: Electronics, Fashion, Beauty, Home (plus at most 1–2 more later). Admin deal images are upload-only — no external URL hotlinking (avoids tracking pixels and broken images). Category images are likewise admin-uploaded.
57. **Value-add features (locked):**
    - In v0.1: guest→account conversion prompt (after N watches/saves, gentle CTA to save progress); creator upload drafts with autosave (title/link/fields survive leaving mid-upload); copy-link button on deals (one tap copies the public deal URL for WhatsApp/Instagram bios).
    - Deferred follow-ups (not v0.1): Trending this week feed tab; follow-categories (interest chips) for feed cold start + category alerts; pin-one-video on creator profiles.
58. **Second-sweep details (locked):**
    - Banned-merchant cascade: banning a merchant auto-hides all live deals and videos linked to that merchant immediately.
    - Deal edit-after-publish: edits to a live deal pass the same auto-checks, show a "last edited" timestamp, are audit-logged, and do not re-enter the approval queue (admin is the only editor).
    - Duplicate-report prevention: one user can report the same item once; repeats don't count toward the auto-hide threshold.
    - Suspend vs ban: suspend = temporary (uploads blocked, videos hidden, status on profile); ban = permanent (same, plus no re-application and account lock).
    - Notification deep links: tapping a notification opens the exact video/deal/creator.
    - Follow-feed empty state: "Follow creators you like" with a discover-creators link when the user follows nobody.
    - Avatar/profile editing: edit name, bio, avatar (upload, not URL) from settings; unique @handle with a friendly error.
    - Service-worker update prompt: gentle "Update available — refresh" prompt when a new app version exists (no silent breaking updates).
    - Save management: un-save from the Saved screen, newest-first sorting, save count shown.
    - Sponsorship slot conflict guard: overlapping active bookings on the same slot are rejected with an error.
    - Timezone consistency: deal validity and scheduler times stored/displayed in IST; crons run in UTC with IST conversions applied.
59. **Bottleneck resolutions (locked):**
    - Admin flow: dashboard visibility only in v0.1 — queue sizes and oldest-pending ages shown on the admin dashboard; no formal SLAs.
    - Video fallback: degraded mode — if Bunny Stream playback fails, the app (feed/deals/search/profiles) still works; the player shows a clear "Playback unavailable — try again later" state with retry. No second CDN in v0.1; schema stores provider + URLs so a swap is possible later.
    - Cache invalidation: deal/hub pages edge-cached with a 60s TTL, plus a cache purge on deal status changes (expire/edit).
    - Event retention: raw events 90 days; daily aggregates kept forever; batched writes (flush every ~10s or 500 events).
    - Auto-hide window: 3+ distinct reports within 72h auto-hides content pending admin review.
    - Guest→account conversion KPI: tracked and reviewed (conversion rate of guests prompted).
60. **Performance requirements (hot paths — design in, never retrofit):**
    - Feed: precomputed, edge-cached feed JSON (60s TTL); materialized counters (never live COUNT(*)); windowed/keyset pagination; cached candidate lists for rules-based scoring. No N+1 query shapes per request.
    - Video playback: HLS segments served only from the CDN; manifest signed once per session; no per-segment origin/DB/auth calls.
    - Redirect endpoint (`/r/{id}`): edge-served; 302 fires before logging; click logging is async and batched.
    - Search: pg_trgm/full-text indexes; capped results; client debounce; never in the hot feed path.
    - Analytics events: async batch pipeline (flush ~10s/500 events); never written inline in request cycles.
    - Cron sweeps: targeted indexed queries (e.g., saved-deal expiry by `(deal_id, expires_at)`), never full-table scans.
    - Public deal pages: static/ISR with the 60s TTL + purge on change (crawler-safe).
    - Counter display: materialized counters updated by the event pipeline.
    - Personalization scoring: precomputed/cached scored candidate lists per active session window; not computed per swipe.
    - Push fan-out: chunked, queued — never synchronous in the upload request.
    - Images: all avatars/deal/category images via the Bunny optimizer zone (width/format params); raw uploads never served directly.
    - Indexes: `(status, expires_at)`, `(status, discount_pct)`, `(merchant_id, status)` so sorting/filters stay cheap.
61. **Design language (research-locked — see design-research.md for sources):**
    - **Two modes, one system:** feed/player chrome is dark and immersive (near-black surfaces over full-bleed video, frosted 12% white controls); all transactional surfaces (deals hub, product pages, search, saved, auth, settings) are light and clean (white/off-white, charcoal text). Grounded in attention science (dark = immersion) + commerce color data (white = product clarity; up to 90% of snap judgments are color-based).
    - **Color discipline (anti-rainbow):** grayscale/white/black base; ONE accent — vermillion `#E8491D` / `#C93E17` — reserved for the single CTA per surface (contrast-first, +32.5% CTA CTR data). Semantic colors only: green = verified/success/trust, red = sale/urgency/errors, gold = review stars. No decorative color.
    - **Typography:** Geist (locked). Hierarchy via weight + size, not color.
    - **Motion:** micro-interactions only (like burst, sheet slide, skeleton shimmer); transform+opacity; honor reduced motion; Doherty threshold <400ms with skeletons.
    - **Thumb-zone compliance:** bottom nav (5 items) + bottom sheets + right-rail actions in thumb reach; primary confirmations in bottom sheets; never require top-corner reaches.
    - **Law-driven layout:** one primary action per surface (Hick's); max 4–5 info units per deal card (Miller's); chunked card layout (price block, merchant block, validity block); the single colored CTA relies on Von Restorff isolation.
    - **Trust layer (psychology-backed):** verified badges, creator identity, real counts, transparent price (reference struck + current), sponsor labels.
    - **Video-first:** UI never covers the product longer than needed; product entry is native to the viewing moment (TikTok Shop lesson); notifications separated from feed.
62. **Video specifications (locked):**
    - **Length:** 15–60 seconds (vertical 9:16, full-screen on mobile).
    - **File size:** max 50 MB per source upload.
    - **Resolution:** source up to 1080p; delivery uses an adaptive ladder.
    - **Auto-optimization (default):** playback quality adjusts dynamically to network strength to prevent excessive data drain.
    - **Wi-Fi quality toggle:** users may manually enable high-quality playback, shown/available when on Wi-Fi.
    - **Mobile-data warning:** attempting to enable high-quality playback while on mobile data shows a caution/warning prompt before the setting is enabled.
    - **Autoplay policy:** muted autoplay in the feed; sound on explicit tap.

## Unit Economics (skeleton, 2026-11-16)

Assumptions are explicit and editable; formulas are shown so any cell can be re-computed. Currency in USD; notes for INR where relevant. DAU/MAU assumed at 10–20% (20k–40k DAU at 200k MAU).

### Delivery cost per DAU (video CDN egress)

| Scenario | Watch time/DAU | Avg bitrate | Watched/day | ×1.5 overfetch | GB/DAU/mo | @ $0.07/GB |
|---|---|---|---|---|---|---|
| Conservative | 10 min (600 s) | 1.0 Mbps | 75 MB | 112.5 MB | 3.4 | $0.24 |
| Base | 15 min (900 s) | 1.5 Mbps | 169 MB | 253 MB | 7.6 | $0.53 |
| Optimistic | 20 min (1200 s) | 2.0 Mbps | 300 MB | 450 MB | 13.5 | $0.95 |

Monthly delivery bill: **20k DAU → $4.7k / $10.6k / $18.9k** · 40k DAU → $9.4k / $21.3k / $37.8k.

Add ~30% for storage + transcode + database + hosting + analytics (managed stack): break-even revenue per DAU/mo becomes ≈ **$0.31 / $0.69 / $1.23**.

### Revenue per DAU/mo

| Source | Conservative | Base | Optimistic |
|---|---|---|---|
| Admin-curated affiliate (5% commission) | 2% CTR, 3% buy, AOV $20 → $0.05 | 5% CTR, 5% buy, AOV $30 → $0.11 | 10% CTR, 8% buy, AOV $50 → $0.60 |
| Hub sponsorship (feature slots) | 5 slots × $100/wk → $0.10 | 10 slots × $200/wk → $0.40 | 20 slots × $500/wk → $2.00 |
| **Total** | **$0.15** | **$0.51** | **$2.60** |

### Verdict

- **Conservative: loses money** — $0.15 revenue vs $0.31 break-even, before salaries.
- **Base: roughly break-even on infrastructure only** — $0.51 vs $0.69; nothing left for team, tooling, or profit.
- **Optimistic: viable** — $2.60 vs $1.23; margin emerges only at the aggressive end of both assumptions.

This is the reviewers' core economics objection, now quantified. Levers to close the gap: (1) lower delivery cost per DAU (720p-default rendition ladder, no 4K ingestion, cap preload to next 1–2 clips — each ~20–30% off egress); (2) raise sponsorship yield (more slots, higher fees — requires audience proof); (3) add a third monetization rail later (e.g., video ads / promoted organic content) once trust exists; (4) keep India context in mind: flip to INR pricing and AOVs (₹500–2,500) with the same commission structure — the ratios hold, absolute numbers rescale.

## Goals vs. Non-Goals

**In-Scope Goals:**
- A web-only, installable PWA as the single product surface.
- Short-video product discovery: a feed of product videos with in-video or adjacent product surfaces (product sheet, tap target, outbound link).
- Creator publishing: upload flow, a creator profile, and a defined (paid or unpaid) creator value proposition.
- Admin-curated Deals hub: deal lifecycle (draft → approved → live → expired/archived), coupon/price fields, and a review workflow.
- Hub sponsorship: brands pay to feature deals inside the hub, with labeling and a booking model. No sponsored video content in v0.1.
- Affiliate tracking: click redirect, attribution, and click/impression logging feeding admin reports.
- Moderation, bot defense, audit logging, and consent/disclosure surfaces from day one.
- A unit-economics model and scale target documented before build.

**Out-of-Scope Non-Goals:**
- Native iOS/Android apps (web-only PWA).
- In-app checkout or payments (external merchant checkout only; no cart/wallet).
- Creator payouts in v0.1: creators earn directly from their own external affiliate programs; the platform issues no links and pays no commissions.
- Sponsored video content, in-feed sponsored units, or banners outside the hub in v0.1 (hub sponsorship only).
- Recommendation algorithms beyond basic category/tag browsing and simple search in v0.1.
- DMs and social graph (follow and comments are in the v0.1 MVP).
- Building from a blank slate when proven modules already exist in the org (fork-and-reuse is the default unless the niche wedge says otherwise).

## Alternatives Weighed

- **Greenfield build from scratch.** Rejected by reviewers as the highest-cost path: it duplicates auth, video pipeline, moderation, consent, and PWA work that already exists in the org. **The author has accepted this cost and confirmed pure greenfield** — full independence, no fork-and-reuse, no Getnayi code. The single remaining question is the product's own wedge (niche, positioning) — not a technical decision, but a strategic one to be answered in the draft phase.
- **Platform-issued affiliate links / platform-paid commissions.** Rejected by the author. Creators bring their own affiliate memberships (Amazon, Flipkart, Meesho, etc.) and earn directly; the platform only redirects viewers to the creator's link and gates merchants via an allowlist with a review-request flow. This removes payout rails, tax handling, and commission accounting from v0.1.
- **In-feed sponsored videos / banners outside the hub.** Rejected by the author. Sponsorship is confined to the Deals hub itself in v0.1, which preserves the trust boundary and shrinks the B2B advertising surface.
- **Extending the existing Getnayi app.** Rejected by the author: the user explicitly chose "separate new codebase" over "build into Getnayi." Noted as the lowest-cost path if the wedge question cannot be answered.
- **Self-hosted video packaging vs managed vendor.** Managed vendor (Bunny Stream-class, Mux, Cloudflare Stream) selected by reviewers as the low-risk path; self-hosted HLS means owning segment storage, manifest generation, and cache invalidation as a full-time burden.
- **Client-side vs server-side attribution.** A click-redirect endpoint with async logging was selected as the platform's own source of truth, with affiliate-network data as an event source, not part of the primary schema. Ad-blocker and privacy-mode measurement loss must be accepted and documented.
- **Manual curation vs automated vetting.** Pure manual curation was rejected as a serial bottleneck that scales linearly with catalog size; the chosen shape is automated vetting with human exception review.
- **Launching feed + deals + creators all at once.** Rejected as a cold-start trap; the proposed order is deals/curation first, creator video layered on after an audience exists.

## Key Decisions & Staging for Next Steps

1. ~~Resolve the wedge question~~ **DONE:** pure greenfield confirmed by author; cost accepted. **Wedge sharpened:** creator-first economics (100% affiliate commissions to creators) + India-first launch (Meesho/Flipkart/Amazon India as accepted merchants).
2. ~~Write the missing definitions~~ **DONE:** deal predicate (price-discount, ≥10% off), MVP list (feed, video detail, deals hub, creator upload, auth, minimal admin, search, profiles), creator compensation (external programs only, no platform pay), sponsored/curated boundary (hub sponsorship only), scale target (200k MAU), discovery loop (vertical swipe feed; bottom sheet + full product page on mobile/browser, persistent rail on desktop; like/save/share/follow/comments), and success event (product opens). **Unit-economics table done** (skeleton, assumptions editable). Also resolved in the refinement pass: deals hub UX, product surfaces, feed recommendation (rules-based, ML-ready), search/browse+hub, saved/profile, follow, comments, report flow, states, notifications, data model outline, auth, currency/language, deal lifecycle, admin console/roles, analytics events, affiliate click routing, no-conversion stance, cron jobs, branding (Getnayi name, new build) + marketing/app site split, security, QA gates, deployment/drift, observability, legal/disclosures, support/FAQ, launch KPIs, PWA offline.
3. **Lock the unit economics:** DAU × watch-time × bitrate × price/GB vs revenue per DAU from deals and sponsors; the 200k MAU target with QPS envelopes and a hot-video spike plan.
4. **Choose the stack and video vendor**, and write the schema as versioned migrations with RLS from day one. Prefer the org's proven patterns (Supabase Postgres + RLS, Next.js, Vercel, managed video vendor).
5. **Split the store from analytics** (append-only event stream; debounced aggregates in the transactional DB); edge-cache the feed and catalog.
6. **Cap the video pipeline at every seam:** source bitrate, rendition ladder, per-session bytes, storage retention policy.
7. **Design the admin control plane** as a separate gated app with MFA, audit log, RPC-only writes, scheduled publish/expire (TZ-correct), and draft-invisibility enforced at the query layer.
8. **Budget moderation, bot defense, disclosure, and consent** as first-class launch items, not follow-ups.
9. **Sequencing (from implementation-readiness):** spec freeze (items 1–3) → foundation (repo, CI, auth, PWA shell, data model) → video pipeline spike (upload → transcode → play) → consumer surfaces (feed, watch, deals hub) → creator publishing + admin console → monetization ops (redirect + click logging, placement serving, sponsor reports) → hardening (moderation, monitoring, cost alerts, legal surface).
10. **Shape the first build as a curation-first experience** if the cold-start inversion is adopted: the deals hub as the initial product, creator video added when audience and trust exist.
