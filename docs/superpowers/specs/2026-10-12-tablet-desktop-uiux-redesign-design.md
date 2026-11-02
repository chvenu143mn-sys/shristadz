# Tablet + Desktop UI/UX — Design Brief (draft)

**Status:** waiting on Penpot MCP connection. No boards drawn yet.
**Date:** 2026-10-12

## Goal

Take the **existing** Getnayi app as it is, and produce **separate, purpose-built tablet and desktop UI/UX designs** derived from the current mobile design. Not a rebrand, not an information-architecture change — an extension of what exists.

## Confirmed decisions

| Decision | Answer |
|---|---|
| Scope | **Everything** — all screens, not a subset |
| Source design | The present mobile app |
| Output medium | **Penpot only** — work waits until Penpot is connected, nothing is ported from another tool |
| Fidelity | Keep brand + components, but **fix the parts that feel weak** as I go (crowded rails, tiny text, empty areas) |

## What already exists in code (not to be reinvented)

All three device classes are already implemented in CSS:

- **Mobile** `<768px` — bottom nav, 520px `sh-main`, in-video `fn-dock`, immersive
- **Tablet** `768–1023px` — `feednext.css:1619` — 232px SideNav + centered 440px stage; `.fn-dt-right` product rail **hidden** (232+440+340 > 768px), so products fall back to the in-video dock
- **Desktop** `>=1024px` — `feednext.css:1657` — 232px SideNav + 440px stage + `.fn-dt-right` product panel (max 340px)

Design work therefore covers roughly **50 routes x 2 device classes**.

## Locked constraints that still apply

From `DESIGN.md` and `AGENTS.md`:

- Pure black canvas `#000000`; solid surfaces `#111318` / `#18191F`
- Geist Sans (`var(--font-geist-sans)`); system stack is fallback only
- One accent: vermillion `#E8491D`, filled CTA `#C93E17`. Legacy orange `#FF6A00` banned
- Like `#FE2C55`, Verified `#D7D9DE` neutral grey, no blue
- Radius 12px on buttons/cards/inputs; pill only for chips, toggles, avatars
- Frosted glass `rgba(255,255,255,0.12)` + `blur(20px)` **only on video overlays**
- No uppercase labels, no colored CTAs on product cards, no drop shadows on cards, no serif
- No custom illustrations — Lucide icons only (`npm run verify:illustrations`)
- Breakpoints are **768 and 1024 only**

## Batching plan

Reviewed and approved one batch at a time before moving on.

| Batch | Screens | Boards |
|---|---|---|
| 1 | Feed, Deals, Discover | 6 |
| 2 | Product, Video, Search results, Categories | 8 |
| 3 | Profile, Creator, Brand, Public user | 8 |
| 4 | Upload, Saved, Activity, Alerts | 8 |
| 5 | Settings + 9 sub-pages, Security | 20 |
| 6 | Auth: login, signup, forgot, reset, onboarding | 10 |
| 7 | About, Help, Contact, Legal, static | ~8 |

## Open items to resolve during batch 1

- What "weak" concretely means, per screen — needs a look at each surface before proposing fixes
- Whether tablet keeps the 440px stage or gets its own wider treatment
- How the product rail is meant to behave on tablet, given it is currently hidden

## Unresolved tooling

- Penpot MCP tools are **unavailable in the current session** — reported by the system as no longer provided. Must be reconnected before any board is drawn.
- `design-taste-frontend` skill is mandated by `AGENTS.md` but is **not installed** on this machine (only `graphify` present locally). Substitute to be confirmed with the user.
- `.superpowers/` is not in `.gitignore` — brainstorm artifacts currently untracked but unignored.