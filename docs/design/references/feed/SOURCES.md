# Reference source metadata — Home / Video Feed

Baseline correction: 2026-11-06
Primary capture tool: `scripts/capture-viewports.mjs` (Playwright 1.63.0,
`browser.newContext({ viewport })` + optional consent click), dimension-validated.
Full index: `MANIFEST.json`; spec: `SPEC-feed.md`; captures: `viewports/` + `viewports-prod/`.

## Baseline findings
- **Feed failure root cause:** the earlier `getnayi-feed-before-*` captures were taken
  with a placeholder `NEXT_PUBLIC_SUPABASE_ANON_KEY='anon'` override → Supabase calls
  failed → `GET /api/feed` returned 500 → “Feed fetch failed”. Not an app defect.
- **Current prod content:** 0 PUBLISHED videos (3 REMOVED). With correct env the feed
  resolves `200 {"videos":[],"viewerId":null}` and shows the empty state
  (“No videos yet”).
- **“2 Issues” badge:** Next.js dev-overlay counter for background guest 401s
  (consent/legal + notifications endpoints). Not present in the production build;
  not an application defect.

## Reference status
| File | Source URL | Status |
|---|---|---|
| `viewports/getnayi-feed-consent-before-{390x844,430x932,768x1024,1440x900}.png` | http://localhost:3000/feed | Fresh-context consent state (4 viewports, validated) |
| `viewports/getnayi-feed-loaded-{390x844,430x932,768x1024,1440x900}.png` | http://localhost:3000/feed | Post-consent feed state (4 viewports, validated) |
| `viewports-prod/prod-feed-{390x844,430x932,768x1024,1440x900}.png` | https://www.getnayi.com/feed | Production build (4 viewports, validated) |
| `viewports/ref-pinterest-{390x844,430x932,768x1024,1440x900}.png` | https://www.pinterest.com/ | Desktop: editorial composition/discovery reference. Mobile: NOT a responsive reference (horizontal clipping) |
| `ref-tiktok-blocked.png` | https://www.tiktok.com/foryou | Region-blocked (India). Not usable |
| `ref-instagram-login-wall.png` | https://www.instagram.com/ | Login wall. Not usable |

## Remaining requirements
- A verified short-video feed reference (Instagram Reels / TikTok) is still
  **unavailable**; do not fabricate.
- Content-rich demo (scrolling/playback/creator/product interaction) requires a
  test environment with published videos (staging content or supported upload
  workflow with staging Bunny credentials). Not available in this session.
- All visual scorecard dimensions remain NOT VERIFIED until an external
  image-capable reviewer inspects the PNGs.
