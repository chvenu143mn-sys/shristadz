# Getnayi Premium Redesign — S3 Surface Finish & Token Port Design

**Status:** Pending approval
**Prerequisite cleared:** pre-S3 gates shipped in `f35a308` (legacy headers, accent misuse, translucent fills — all fixtures/tests passing).
**Reading this as:** surface-finish + admin token-port spec for Phase 1 users and Getnayi admin staff, locked `DESIGN.md` language wins over generic taste rules.

## 0. Governing rules (inherited from S1/S2, binding)

1. Pure `#000000` canvas; solid charcoal surfaces — no translucent white fills outside glass-over-video.
2. Orange accent only on the single sanctioned primary CTA per surface. Like `#FE2C55`. Main app verified is neutral `#D7D9DE`.
3. System fonts only. Radius `rmd 12px` for components/controls; `full` reserved for pills/avatars/toggles.
4. Tokens only from `src/design-system/` — no raw hex, no ad hoc utilities.
5. Reuse primitives in `src/components/ui/` and `src/components/states/`. One product, one design language.
6. Any new text filter or keypress-driven request must use `useDebouncedValue` (or the established 200–250ms pattern as in followers/following/blocked).
7. Feed browser behaviors (first-unmute sessionStorage, play/pause visual feedback in `VideoCard`) are preserved, not refactored.
8. Every touched surface gets premium visual upgrade — not merely compliance fixes.
9. No comments in code unless asked. Tests co-located (`*.test.tsx` near the component). Typecheck + lint + `npx vitest run` must stay green.

## 1. Scope of THIS spec (S3)

Finish the surfaces shipped in S1/S2, adopt state primitives everywhere, adopt the carousel beyond feed, add multi-product editing on upload, and port the token layer to admin **without changing admin's identity (lime `#9FFF00` accent stays)**.

In scope: token layer completion (main + admin), state adoption, feed polish, Discovery, product externally, profile, search results, notifications/activity, settings rows, remaining pages audit, carousel adoption, multi-product upload editing, responsive + a11y + visual-regression sweep.

Out of scope (kept here so scope-creep is visible): audio processing, push notification delivery schema, video/product compression, Bunny Optimizer pull-zone work.

## 2. Token layer completion

### 2.1 New semantic tokens (both apps)

Add to `src/design-system/colors.ts` and mirror in `apps/admin/src/design-system/colors.ts`:

- `surface3` — elevated modular surface (used when 2+ layers of hierarchy are needed).
- `success` — success green for confirmations toasts/banners.
- `error` / `danger` — error red for destructive + failure states.
- `warning` — net-new for both apps.

Every new token gets a type-export, a demo usage in tests, and all legacy hardcoded fills are replaced.

### 2.2 Spacing wiring (admin only)

`apps/admin/src/design-system/spacing.ts` already exports the scale array but `apps/admin/tailwind.config.ts` does not reference it. Wire:

```ts
spacing: spacing.reduce((acc, v, i) => ({ ...acc, [`sp-${i}`]: `${v}px` }), {}),
```

Then convert all margin/padding arbitrary values in admin to token classes.

### 2.3 Admin verified token

Admin keeps `verified: '#1DA1F2'` for now (admin identity). Main app already neutral.

### 2.4 Modes

No light mode yet. Dark first, both apps.

## 3. Adopt state primitives everywhere

`src/components/states/*` exports `LoadingState`, `ErrorState`, `EmptyState`, `SuccessState` — all tested. Adoption:

| Surface | Current | Change |
|---|---|---|
| Feed (`FeedClient.tsx`) | hand-rolled spinner `border-white/30 border-t-white`, inline retry button | Replace with `LoadingState` + `ErrorState`. Keep poster-first UX. |
| Search results | local `function EmptyState` copy | Reuse shared `EmptyState`; pass tab/query as props. |
| Profile | inline empty | Shared `EmptyState` + `SuccessState` for publish confirmations. |
| Saved / activity / notifications | partial | Shared primitives; `EmptyState` with contextual icon. |
| Upload | inline publish spinner | `SuccessState` on publish-complete overlay. |

Rule: no new hand-rolled spinners or inline retry buttons. All state surfaces must carry `role="status"` / appropriate aria labels. Test files (`states.test.tsx` pattern) must cover new usages.

## 4. Feed polish

- Poster-first load preserved. If no poster yet: `LoadingState` variants.
- Retry on fetch failure → `ErrorState`.
- Hand-labelled spinner at line ~135 gets replaced.
- First-unmute sessionStorage behavior preserved exactly (`VideoCard.tsx` unchanged except for state wiring if trivial).
- Swipe snap behavior unchanged.

## 5. Discovery

- Category/collection cards → pure charcoal, no translucent overlay except over video.
- Empty state uses `EmptyState` with illustration prop.
- Any filter: must be debounced.

## 6. Carousel adoption beyond feed

`Carousel` primitive exists (`src/components/ui/Carousel.tsx`) and is only used by `ProductDock`. Adopt where it reduces vertical height or adds horizontal discovery:

1. **Product rail on video rail below feed** — reuse `ProductDock` pattern.
2. **Profile — "Featured" row** — horizontal carousel of top videos.
3. **Search results — "People" tab** — horizontal people rail.
4. **Settings home page** — optional quick-access carousel of settings actions (behind feature flag if it collides with SettingsRow density).

Rule: carousel must have a consistent control pattern — left/right arrows OR swipe-only (whichever main feed uses); never both.

## 7. Product

- ProductCard unification continues — no combined CTAs (that was S2).
- External links keep the target="_blank" rel noopener pattern.
- No new price display patterns — just rendering unification on product cards.

## 8. Profile

- Header, stats, tabs — solid surfaces, token-driven.
- Empty post list: shared `EmptyState` with contextual CTA.
- Edit-profile sheet uses the same Sheet hardening as everywhere.

## 9. Search results

- Tabs → same `Tabs` primitive (accent color already neutralized per S2 fix).
- Empty per tab → shared `EmptyState`.
- Loading → shared `LoadingState` (not just a global spinner).

## 10. Notifications / Activity

- List rows: `SettingsRow`-style density; icon strip aligned.
- Unread badge: subtle accent indicator (token-driven), not raw accent background.
- Load more → `LoadingState` inline.

## 11. Settings

- All rows render through `SettingsRow` (icon → label → value/toggle).
- Group dividers: `line` token, solid charcoal only.
- Destructive actions (block/unblock, delete) use the new `error` semantic token.
- Debounced blocked-list filter stays (200ms).

## 12. Remaining pages audit (legal / consent / reset-password)

No new legacy headers (that was the pre-S3 gate). Verify:

1. Legal markdown wrapping uses the `line` / `surface` token.
2. Reset-password form has a success overlay using `SuccessState`.
3. Consent checkboxes are token-driven.

## 13. Upload — multi-product editing

Current: singular product link via `ProductSheet` in `upload/page.tsx`. Change:

### 13.1 Schema

```ts
type ProductData = {
  id?: string;
  title: string;
  url: string;
  price?: string;
  imageUrl?: string;
  description?: string;
};
const [products, setProducts] = useState<ProductData[]>([]);
```

Keep the singular create flow where `products.length === 1` is the default. Adding more products = tap "+ Add another product".

### 13.2 ProductSheet reuse

The existing `ProductSheet` accepts one product. Upgrade to an edit-mode toggle:

- When editing: show fields, "Save changes" CTA.
- When removing: "Remove product" (non-destructive UX — confirm modal before delete on multi).
- FormData posts to `/api/videos` only uses first product for Phase 1 (multi-product backend is future S). But the UI must render and store all products client-side (for future API compatibility).

### 13.3 Product picker

Below the caption: horizontal `Carousel` of linked products + "+" tile → opens `ProductSheet`. When max 1 per Phase 1 backend, disable add-if-full.

### 13.4 Publishing UX

Same publish overlay + `SuccessState` on success.

## 14. Responsive + a11y + visual-regression sweep

- All touched surfaces get a Reticle visual regression pass (before/after screenshots; report only, no auto-fix loops).
- a11y: `aria-labels` on every icon-only button, `role="status"` on toasts/states, focus rings visible on keyboard, contrast audit on `surface2` text.
- Responsive: mobile-first; carousels get -2 item count at desktop width.

## 15. What S3 must NOT do

1. No backend changes to `/api/products/check-url` or `/api/videos` beyond adding multi-product support (the client must land products in one FormData before publishing — don't add a second API call).
2. No redesign of admin app identity. Lime accent `#9FFF00` stays.
3. No light mode.
4. No freshly-created page types (web search, profile stats expansion). Stay in scope.
5. No refactor of feed engine internals — feed browser behaviors preserved as-is.

## 16. Acceptance criteria

1. All state primitives replaced hand-rolled spinners/retry in the listed surfaces; `npx vitest run` green.
2. `src/design-system/colors.ts` gains `surface3`, `success`, `error`, `warning`; admin mirrors.
3. Admin Tailwind config wires spacing token; admin `lineStrong` / new semantic tokens land.
4. Multi-product upload renders + deletes + submits; FormData carries all products; single product still publishes as before.
5. Carousel appears in ≥ 2 new locations (product rail + profile featured).
6. Search local EmptyState removed; shared `EmptyState` used in ≥ 4 surfaces.
7. `npm run typecheck`, `npm run lint`, `npx vitest run` all pass at the last commit.
8. Visual regression report shows no layout drift on feed, profile, settings, upload.

## 17. Test list

| Test | Verifies |
|---|---|
| States components render with new props | Token adoption |
| FeedClient uses LoadingState not hand-rolled spinner | S3 scope |
| Upload multi-product add/remove/submit | Upload feature |
| Carousel renders ≥ 2 instances | Adoption |
| Admin colors.ts semantic exports | Token port |
| No hardcoded #hex in new files | Token-only rule |

## 18. Sign-off

- [ ] Engineering review (create implementation plan from this spec)
- [ ] Design review (confirm tokens and state usage with screenshots)
- [ ] Security review (multi-product backend compatibility, no token leaks)
