# Product Detail Page — Design Spec

Date: 2026-08-18
Status: Approved scope (Core + along-items 1–4)

## Goal

Tapping a product in the feed (or discover rail) opens an internal `/product/[id]` detail page instead of jumping straight to the external shop URL. The page shows all content a creator uploaded for the product (title, price, image, description, affiliate flag) plus video/creator context. The external "Shop now" jump moves to the detail page CTA.

## Current State

- Feed tap (`src/features/feed/ProductDock.tsx:26`) does `window.open(product.url)` after an auth gate. No internal page exists.
- Upload page product sheet collects only title, URL, price. `ProductLink.imageUrl` and `isAffiliate` exist in schema but are never set from the UI; there is no description field.
- `src/lib/product-url.ts` already provides `sanitizeProductUrl` (UTM/tracking-param strip) and `isKnownMarketplace` — reuse, do not duplicate.
- Video detail page (`src/app/(main)/video/[id]/page.tsx`) is the pattern to mirror: RPC + `cache()` loader, `generateMetadata`, client player wrapper.
- `Report` model has `videoId String?` only — needs optional `productId`.

## 1. Schema Changes (Prisma + Supabase)

- `ProductLink.description String?` — nullable, backward compatible.
- `Report.productId String?` — optional, with FK to `ProductLink` (`onDelete: SetNull`) and `@@index([productId])`.
- New RPC `get_product_detail(p_product_id text)` returning: product row (with `videoId`), source video summary (id, title, thumbnailUrl, duration, viewCount, likeCount, commentCount, category), creator (id, username, displayName, image, isVerified, followerCount), and sibling products (all `ProductLink` rows on the same video, including id, title, price, imageUrl, isAffiliate). One round trip, mirrors `get_video_detail`/`get_products_data`.
- `db:push` — safe for these two Prisma-modeled tables (no unmodeled tables involved).

## 2. API Routes

- `GET /api/products/[id]` — server client → RPC `get_product_detail`; 404 on missing product; same rate-limit (`120/min` pattern), `applyHeaders` + `sharedCacheHeaders({ ttlSeconds: 300, swrSeconds: 600 })` as in `src/app/api/products/route.ts`; `error` → 500.
- `POST /api/products/upload-image` — multipart image upload; validates type (jpeg/png/webp) and size (≤5 MB); uploads to Bunny Storage via `src/lib/bunny.ts` helpers; returns `{ url }` rewritten through the storage pull zone (reuse the same pattern as avatar uploads). Rejects oversized/invalid with 400.

## 3. Upload Page (product sheet)

Two optional fields added to the existing sheet (title/url/price untouched):

- **Product image** — file picker; on select, uploads immediately via `POST /api/products/upload-image`, shows thumbnail preview + remove option; sent to the create-video route as `productImage` (new form field, only when set).
- **Description** — textarea, 500-char max, sent as `productDescription`.
- URL field: run `sanitizeProductUrl` on save; if the result is empty or the host is not `isKnownMarketplace`, keep it but flag with inline hint (not a hard block).
- Affiliate detection: `isAffiliate` derived from known affiliate/tracking markers in the URL (e.g. `tag=`, `aff_`, `cjevent`, existing TRACKING_PARAMS) — lightweight heuristic, stored on the row.

## 4. Product Detail Page — `src/app/(main)/product/[id]/page.tsx`

Server component mirroring the video page structure:

- `cache()` loader calling RPC via server client; `generateMetadata` (title, description, OG `og:type=product`, image from `imageUrl` or video thumbnail, canonical URL; "Product not found" fallback).
- Sections top→bottom:
  1. Product image (or design-system placeholder when null)
  2. Title, price (`₹` formatting, tabular numerals)
  3. Affiliate badge + disclosure line "This link is an affiliate link — we may earn a commission" when `isAffiliate`
  4. Description (when present)
  5. **Shop now** primary CTA (orange `#FF6A00` token — single primary CTA on this surface) → external URL, `target=_blank rel="noopener noreferrer"`, URL sanitized at render
  6. Source video card: thumbnail, duration, view/like/comment counts → links to `/video/[id]`
  7. Creator card: avatar, displayName, username, verified badge, follow button (reuses existing follow infrastructure; hidden when viewing own product)
  8. Sibling products rail (same-video products, `ProductRail`-style horizontal carousel, each tapping → `/product/[id]`)
  9. Report link → existing report flow extended for `productId`
- `notFound()` on missing product; loading/empty states per DESIGN.md tokens and illustrations.
- All tokens from `src/design-system/`, no raw hex, no new fonts.

## 5. Feed & Discover Wiring

- `ProductDock.tsx`: add `id: string` to the `Product` type; `openProduct` → `router.push(`/product/${product.id}`)` (login redirect preserved for guests, redirect target updated to the product page).
- `FeedUI.tsx`: pass `id` through the product mapping (source already has it via `loadFeed`/mappers).
- Discover rail (`loadDiscover.ts` products) — same change so discovery products open the detail page too.

## 6. Sanitization & Compliance

- Upload path: `sanitizeProductUrl` before persist; affiliate heuristic sets `isAffiliate`.
- Render path: detail page CTA re-runs `sanitizeProductUrl` (belt-and-braces; stored value is already clean).
- Disclosure line required when `isAffiliate` (consumer-trust/legal).

## 7. Tests

- Update `ProductDock.test.tsx`: tap navigates internally (`/product/<id>`), guest still routes to login with redirect.
- New: product page loader test (RPC shape → mapped output) and `GET /api/products/[id]` handler test (200 / 404 / rate-limit), matching existing route test patterns.

## Out of Scope (stand-alone follow-ups, not in this build)

- Product wishlist/save (`ProductSave` table + heart)
- `/shop` trending-product discovery page
- Click analytics (`clickCount` column/RPC)
- Product URLs in sitemap
- Numeric price + currency columns

## Open Risks

- RPC must be created in Supabase before the page works; deploy order: migration/RPC → API route → page → feed wiring.
- Bunny Storage product-image bucket must exist (or reuse existing avatar bucket) — verify during implementation.
