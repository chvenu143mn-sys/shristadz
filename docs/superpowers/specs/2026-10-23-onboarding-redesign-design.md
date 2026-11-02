# Onboarding Redesign — Read-First Profile Flow (2026-10-23)

Status: APPROVED (brainstorming complete; user approved approach A + design + 4 edge-case safeguards). Implementation proceeds per the companion plan in `docs/superpowers/plans/`.

## 1 · Context

The current onboarding (`src/app/(auth)/onboarding/OnboardingClient.tsx`, ~450 lines) is a 6-screen stack: three static marketing slides → content-type chips → username → role choice maze. Research (NN/g, Android Developers guidance, Appcues, Duolingo/TikTok/Pinterest teardowns) shows static feature carousels are an anti-pattern, questions must visibly pay off, and the fastest path to the aha-moment wins.

Verified problems in this codebase:
- Slides 0–2 are a tap-through carousel; nothing is retained.
- The "content types" step writes `User.contentPreferences`, which **nothing consumes** (grep-verified: only the types file + `flow-actions.ts` reference it). Effort with zero payoff.
- The app's real personalization asset — the `Category` table (`id, name, slug, icon, imageUrl`) used by deals, creator setup, and brand applications — is unused at onboarding.
- The final screen presents path cards AND three duplicate path buttons.
- No payoff moment: selection input is never echoed back before/after completion.

## 2 · Goals / Non-goals

**Goals**
- Replace the client flow with 4 screens (Welcome → Interests photo cards → Username → Intent + payoff) inside the locked design system (pure black, charcoal surfaces, vermillion accent on the primary CTA only, Geist Sans).
- Persuade with the research findings: no carousel; category topic selection with visible payoff; progress affordance; per-screen time cue.
- Keep every existing invariant: flow state machine, RPC contract, resume behavior, creator/brand routing, skip semantics.
- Store richer personalization data (`preferredCategories`) for a follow-up feed-ranking ticket.

**Non-goals (explicit)**
- Making the feed *read* `preferredCategories` (follow-up ticket).
- Sub-chip intents (Dry/Oily/Glow) — bigger migration, later.
- Notification prompts, beauty-profile questions — deferred to contextual moments (permission priming).
- Admin-facing onboarding analytics changes.

## 3 · Screens (final)

Chrome (all screens): topbar row (Back left, Skip right; 44px min-height tap targets) → progress row (2px bar + `n/4` tabular count, **its own block — never absolutely positioned — zero overlap invariant**) → scroll body → sticky footer (`padding-bottom: calc(16px + env(safe-area-inset-bottom))`). Transitions: 250ms transform/opacity slide; `prefers-reduced-motion` honored. **Locked from preview round 2:** primary CTA is flex-centered (never top-left clipped); interests tiles at 64px with tightened head/grid spacing; scroll body carries `min-height: 0; overflow-y: auto` so content can never push the footer past the fold; Screen-4 micro clears the bottom edge.

1. **Welcome** (step `welcome`, 1/4) — the user-selected brand WORDMARK at the TOP of the screen: `public/brand/getnayi-wordmark-tight.svg`, an ink-cropped derivative of the repo's existing pure-path master `getnayi-wordmark.svg` (font-independent letterforms, no system-font drift; the brand-kit folder's text-based `getnayi-wordmark.svg` was rejected — it renders per-machine and sits uneven, the user's misalignment complaint). Degradation chain: `getnayi-mark-v2.svg` (kit mark copied beside the Task 1 commit; its dot ships legacy `#FF6A00`, snap to `#E8491D` only on user ask) → text "Getnayi" — a broken-image icon can never render. Headline "From video to product, one tap away.", sub "Watch creators you trust and discover the products & deals they love. No carts, no pressure.", three video-card tiles showing REAL creator profiles pulled server-side from published videos (avatar + @handle + frosted play pill + glass sheen; a missing/failing avatar drops to the lane gradient, an empty instance falls back to decorative product-tag tiles — no mock data in the build). CTA `Get started` (flex-centered) → interests. Skip → complete as viewer (`/feed`).
2. **Interests** (step `interests`, 2/4) — "What do you love?" + 2-column **photo-card** grid of categories (≤12, server-fetched). Tile: `Category.imageUrl` imagery + dark scrim + label; selected = vermillion ring + corner check. Min 3 gates Continue. **Skip always available** (marks the required `interests` step, completion counts, same as today). Category count row/footer microcopy ("3 selected · min 3 · shapes your feed").
3. **Handle** (step `username`, 3/4) — the **only no-Skip screen** (Back only). Live availability check (`GET /api/username/availability`, debounce + monotonic seq-guard as today). Two visual states: available → green border + glow + green ✓ pip with neutral hint; taken/unavailable → red border + glow + red ✗ pip with danger hint, then one-tap suggestion chips (`@<name><suffix>` pool) as lacquer pills. Continue enabled only when valid & available.
4. **Intent → Option C "Visual Feed Summary Card"** (step `creator-intent`, 4/4) — user-pinned spec (structure, ids, copy, selection logic):
   - VIP summary card (vermillion-tinted glow surface, accent hairline): avatar circle with initial + `@handle` (claimed username from Screen 3; `@ananya` in previews) on the left; `✓ Feed Ready` success pill on the right; subtitle `Your personalized discovery feed:`; category pills `✦ Skincare`, `❋ Makeup`, `≈ Haircare` (dark chips on the tinted card; the leading glyph cycles by index for arbitrary categories). Zero selections → VIP card suppressed, static `Your feed is ready to explore.` line instead (§5.3).
   - Headline `Choose your starting mode:`.
   - 3 compact selectable mode pills: 0 `Explore & discover deals` / `Watch real videos & discover curated deals` (default-selected); 1 `Create & earn` / `Post video reviews & build your audience`; 2 `Feature your brand on Deals` / `Buy display slots to showcase your products`. Right-side check indicator: filled accent circle with white check when selected, hairline outline with transparent check when not.
   - **Interaction: select → confirm.** Tapping a pill moves the selected state; the footer CTA text remaps (`Launch Discovery Feed →` / `Start as Creator →` / `Book Brand Deal Slots →`); pressing the CTA = save intent + complete + route (`/feed` · `/settings/billing?intent=creator` · `/brand/application`). Helper subtext `Switch anytime in Settings`.
   - Skip (topbar) stays an instant viewer default → `/feed` (no confirm required).
   - Chrome parity: topbar gains a center `Step n of 4` label (progress row keeps its `n/4` count); progress track 4px pill; scroll body hides its scrollbar.
   - Premium material pass (final ruling, user-directed): **Screens 1–3 premium, Screen 4 clean flat.** Shared chrome premium everywhere: progress fill gradient + glow, tabular step counters, pill-button highlights, footer inset hairline, CTA inset top-light + press state + focus ring, stagger entrance on body children (40ms steps, `prefers-reduced-motion` guarded). Screen 1 (user-directed): real brand LOCKUP at top + REAL creator tiles; lane hairline + inset highlight + depth, brighter glass play-pill; the vermillion mark aura moved with the old centered mark (retired). Screen 2: tile inset highlight, selected-tile vermillion halo + accent drop, check pip halo, tabular counter. Screen 3: field hairline + inset + drop, `:focus-within` vermillion border, greens via the real tokens (`--au-success` = `--color-success` `#30A46C` from `src/design-system/tokens.css`; halos as rgba literals of the token values; `--au-danger` = `#E5484D`), red ✗ pip state on taken, lacquer suggestion chips with hover. **Screen 4 was reverted to the pre-premium flat Option C at the user's explicit veto of the VIP bloom/halos/glow** — plan Task 7 CSS carries the original clean token styling; only shared chrome remains premium there.
   - System conformance: the spec's zinc/emerald/`#eb4526` map to the locked vocabulary (charcoal surfaces, `--au-accent`, `--au-success` token greens). The sticky CTA stays the locked solid `--au-accent-cta` fill — the spec's gradient+glow variant ships verbatim only in the pixel-exact preview page (`optionC-exact.html`), not in production. Lucide icons replace decorative glyphs in the build (Sparkle on pills, Check in indicators); pills keep the exact copy.

## 4 · Architecture

- **Delete:** `OnboardingClient.tsx` (monolith) + its unit test; visual baselines for onboarding are re-authored (§6).
- **Build:** `src/features/auth/onboarding/`
  - `OnboardingFlow.tsx` — step state, checkpoint persistence, sessionStorage selections, back-nav, transition wrapper.
  - `WelcomeScreen.tsx`, `InterestsScreen.tsx`, `UsernameScreen.tsx`, `IntentScreen.tsx` — one purpose each; props in, callbacks out; no nested fetches (categories come as props; only username availability uses fetch).
  - `OnboardingShell.tsx` — the chrome; exposes progress/step slots.
  - `suggestions.ts` — the handles-suggestion generator (name from email + suffix pool), pure & unit-testable.
- **Page:** `src/app/(auth)/onboarding/page.tsx` unchanged in gate logic; now additionally server-fetches categories (`Category` select `id,name,slug,imageUrl`, order name, limit 12) and passes them down.
- **Migration (hand-applied, Supabase SQL editor):** `202610230001_onboarding_categories.sql`
  1. `alter table "User" add column if not exists "preferredCategories" text[] not null default '{}' ...` (model-aware: additive only — no ORM schema-sync is ever run in this repo).
  2. `create or replace function complete_my_onboarding(... existing 3 params ..., p_categories text[] default null)` — **append-only** param with default; body additionally `coalesce(p_categories, ...)`-style write to `preferredCategories` after validating array entries against `Category.slug` (`select only slugs that exist`), then **drop the old 3-arg overload** (repo precedent: 202609250001 drops stale overloads) and re-grant to `authenticated, service_role`.
- **RPC passthrough:** `flow-actions.ts` gains an optional `categories` argument validated with `validCategorySlugs()` (string-array whitelist before `p_categories`), called by the flow at completion time.
- **Type registry rule:** `src/types/database.types.ts` + `apps/admin/src/types/database.types.ts` updated in the SAME commit and kept byte-identical (`verify:lib-fork` governs `lib/`; types have their own rule).

## 5 · Edge-case safeguards (user-approved, mandatory)

1. **Image fallback (Screen 2):** tile renders `Category.imageUrl` via a guarded `<img>` with `onError` + `null`-URL check; beneath it the tile keeps a charcoal/gradient **token** background (`--au-surface-2 → --au-surface-3` gradient) so a null or failed image degrades to the flat-glass tile rather than an empty box. Scrim + label always render.
2. **State persistence (Back/Refresh):** `selectedCategoryIds` and (already-completed) `username` live in `OnboardingFlow` state seeded from **`sessionStorage`** (`getnayi:ob-selections`), re-hydrated on mount and written on every change. Back from 3→2 preserves taps; refresh on 3/4 re-renders the echoed chips on 4. Server checkpoint (`set_my_onboarding_step`) remains the canonical resume pointer; sessionStorage is a per-tab presentation cache only — never authoritative, harmless if stale (selections not offered server-side mid-flow).
3. **Skip fallback copy (Screen 4):** if zero categories are selected, the Option-A status banner is suppressed entirely and a static line `Your feed is ready to explore.` renders in its place (no empty chip row, no label); the echo reappears whenever ≥1 selection exists.
4. **Mobile safe area:** sticky footer bottom padding = `calc(16px + env(safe-area-inset-bottom))`; shell topbar mirrors top inset. No fixed element may place content under the home indicator.

## 6 · Testing

- **Unit:** replace `OnboardingClient.test.tsx` with `OnboardingFlow.test.tsx` (+ `suggestions.test.ts`): render step sequencing from `resumeStep`, min-3 gating, skip counting as `interests`, suggestion generation/apply, availability states (checking/available/taken), intent routing destinations, failure alert + retry, sessionStorage hydration/offline persistence.
- **E2E:** `tests/e2e/onboarding-hashtags-oauth.spec.ts` and `tests/e2e/creator-onboarding.spec.ts` walkers updated to the new screen copy/selectors (same underlying RPC expectations).
- **Visual:** intentional redesign → single `npm run test:visual:update`, every changed onboarding PNG inspected, baselines committed together with code. All other suites must diff 0.
- **Gates:** `typecheck` · `lint` · `verify:css` · `verify:illustrations` · `verify:tokens` · `npm test` (+ admin) · build in temp copy. `npm run verify:illustrations` stays green: no illustration files — tiles use `Category.imageUrl` as real content imagery (explicitly allowed) with the token-gradient fallback.

## 7 · Risks / mitigations

- **RPC arity ambiguity:** new bodies land with explicit drops of the stale 3-arg overload and grants re-established (same commit) — no silent old-body fallback.
- **Resume for half-onboarded users:** shape of `nextOnboardingStep` unchanged; the only visible change is screen count within `welcome` (3 slides → 1) — safe.
- **sessionStorage staleness:** reviewed selections may be stale only within a tab and only before completion, where nothing server-side has been written yet.
- **Category listing volatility:** categories fetched per render; ≤12 keeps payload trivial; empty table → interests screen shows Skip-only guidance (graceful).
