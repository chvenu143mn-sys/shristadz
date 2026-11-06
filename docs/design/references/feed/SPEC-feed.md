# Design specification — Home / Video Feed

Status: **VERIFIED STRUCTURALLY** (DOM metrics + viewport-validated captures, including
production build). Visual dimensions are **NOT VERIFIED** — require an external
image-capable reviewer.

## 1. Baseline correction evidence
- Feed API with real env after consent: `200 {"videos":[],"viewerId":null}` — no error.
- UI empty state renders: “No videos yet — Check back soon…”. (Production has 0
  published videos.)
- Original “Feed fetch failed” was caused by a placeholder anon key in the capture
  environment, not by application code.

## 2. Data sources
- Implementation captures: `viewports/getnayi-feed-loaded-*` (4 viewports, post-consent)
  and `viewports-prod/prod-feed-*` (production build, 4 viewports).
- Consent separation: `viewports/getnayi-feed-consent-before-*` (fresh contexts).
- References: Pinterest desktop (editorial/discovery — valid); Pinterest mobile (not a
  responsive reference); Instagram Reels / TikTok (unavailable — login/region walls).

## 2. Content hierarchy (target)
1. Video — dominant, immersive (full stage).
2. Creator identity — compact, overlays lower-left.
3. Caption — short, 1–3 lines, unobtrusive.
4. Action rail — right edge of video on desktop; overlaid above bottom nav on mobile (follow/comment/save/share).
5. Product discovery — compact dock revealed on demand; must not obscure most of the video.
6. Navigation — persistent but unobtrusive (desktop SideNav; mobile bottom nav).

## 3. Layout composition (structural metrics)
| Region | Desktop 1440×900 | Mobile 390×844 |
|---|---|---|
| Side / bottom nav | 232px left rail | 62px bottom bar |
| Video stage | 440px centered column | full-bleed 390×844 |
| Right rail | product panel ~340px (after x886) | n/a (dock overlay) |
| Overlay text | max ~20% stage height | max ~15% stage height |

## 4. Interaction patterns (required)
- Primary action: follow (creator), like (heart), open product dock.
- Secondary: share, save, creator profile.
- Product dock: open/close overlay; keeps video context (never >60% stage width).
- Keyboard + touch targets ≥44px; focus visible.

## 5. States (must remain)
- Loading skeleton, empty feed, error/retry, single-video, paused/playing, dock open/closed, follow on/off.

## 6. Constant functionality (must not change)
- Snap-scroll video feed, real API data, like/save/follow wiring, Bunny HLS playback, analytics events.

## 7. Differences vs reference (owner-relevant)
- No verified Reels-style reference available (login/region walls). Pinterest verified only as grid-discovery reference, not feed layout. Proceed only after external visual review supplies/verifies a feed reference.
