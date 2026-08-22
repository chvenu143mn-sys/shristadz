# Design: Upload revamp, dual product photos, disclosure badge, category images, agentic readiness

Date: 2026-08-22
Status: Approved (user approved decomposition, titles, and 4-5 lane parallel dispatch)

## Sub-projects

### SP1 — Upload & Product Linking (lanes L1/L2/L3)
- **Cover visible**: new always-visible "Cover" section directly under Video; removed from collapsed "More options" (which becomes "Category & audience"). Preview tile 9:16 like video preview; CTA reads "Add cover" → "Change cover".
- **Dual product photos** in ProductSheet, side-by-side equal `aspect-square` tiles:
  - Left: **"Store image"** — official catalogue photo (existing `imageUrl`, optional).
  - Right: **"Your photo"** — the real product you reviewed (`realImageUrl`, **required to publish**).
  - Both upload through `/api/products/upload-image` (sharp 1024×1024 webp/avif → Bunny `products/{userId}/{ts}{suffix}.{ext}`), exact avatar pipeline clone.
- **Disclosure**: choice already exists at upload; now surfaced as a trust badge on feed surfaces. Labels: SELF_PURCHASED → "Bought it myself", AFFILIATE → "Affiliate link", PAID_PARTNERSHIP → "Paid partnership".
- **Zoom**: viewport explicitly `maximumScale: 5, userScalable: true` (no CSS touch-action locks).

### SP2 — Category image + transfer (lane L4)
- `Category.imageUrl text` column. Admin categories page gains image upload (Bunny storage clone in admin app) + thumbnail display.
- Transfer: `POST /api/categories/[id]/transfer` (admin, service-role) body `{ targetId }`; confirms "Move N videos?"; updates `Video.categoryId`, writes audit log, returns moved count.
- Public surfaces show category title with small round image where present (discover chips, category page header).

### SP3/SP4 — Metadata + Agentic readiness (lane L5)
Priority per Ora audit: failures first.
1. `Vary: Accept` on HTML responses + `Accept: text/markdown` negotiation for key pages (markdown route).
2. Homepage raw HTML: server-rendered H1 + 500+ chars of meaningful text (sr-only intro block preserves visuals).
3. Agent-friendly 404: markdown body with recovery links (home, discover, sitemap.xml, llms.txt); real 404 status preserved.
4. `llms.txt` with when-to-use guidance + developer resources section.
5. JSON-LD on homepage: Organization (contactPoint + address) + WebSite + SoftwareApplication.
6. Trust pages: `/about`, `/contact` (500+ chars each), `/privacy` → existing legal privacy content.
7. og:image via dynamic `opengraph-image.tsx` (ImageResponse), plus og:type already present.

## Non-goals
- No video re-encoding changes; no checkout/payments; no off-page SEO work (brand search ranking) — flagged as product decision.

## Verification
typecheck, lint, vitest, temp-copy build, curl checks (404 code, Vary header, markdown negotiation, llms.txt, JSON-LD presence), Reticle visual pass on upload sheet + category admin.

## Dispatch
Wave 1 migration (columns + RPCs expose `disclosure`) → Wave 2 parallel lanes (L4 admin, L5 agentic as subagents; L1/L2/L3 main agent) → Wave 3 verifier lane.
