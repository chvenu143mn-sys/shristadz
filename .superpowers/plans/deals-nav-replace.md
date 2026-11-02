# Deals replaces Upload in nav + Deals entries (bounded, approved 2026-10-05)

Status legend: TODO | RED | GREEN | DONE

## RED — failing tests first
- [x] DONE `src/components/navigation/BottomNav.test.tsx` — 5 tests
- [x] DONE DiscoverNext test — Deals chip renders with no hasDeals prop
- [x] DONE SettingsClient test — Deals row exists, href /deals
- [x] DONE watched fail: 7 failed / 1 passed (the 1 = unchanged-5-items regression pin)

## GREEN — implementation
- [x] DONE BottomNav.tsx: items swap upload→deals (Tag icon), drop canCreate gate, class renames .sh-nav-create→.sh-nav-cta / .sh-sidenav-create→.sh-sidenav-cta
- [x] DONE shell.css: class renames (geometry untouched — diff shows only the 7 renamed lines)
- [x] DONE SettingsClient.tsx: GENERAL row Deals after Price alerts (Tag icon)
- [x] DONE DiscoverNext.tsx: remove hasDeals gate; loadDiscover.ts + discover/page.tsx: drop count query + prop plumbing
- [x] DONE unit tests re-run: 8/8 green

## e2e rewrite
- [x] DONE tests/e2e/upload-gate.spec.ts — 5 tests: guest/USER/CREATOR Deals accent + no /upload in nav; /upload funnel kept (USER funnel, CREATOR uploader); I1 marker re-pinned on gn_authed stamp + unread-count fetch under forced HttpOnly; badge chain pinned separately (readable session + seeded notification); helpers.ts +seedUnreadNotification

## Docs
- [x] DONE DESIGN.md line 89 (diagram ➕→🏷) + line 105 (Upload-button-exclusive → Deals-button-exclusive)

## Full completion gate
- [x] DONE typecheck + lint + verify:css + verify:illustrations + verify:tokens + npm test (root 524/524 + admin 20/20; admin typecheck+lint clean)
- [x] DONE e2e: upload-gate 5, guards 3, deals 5, auth 2 — 15/15
- [x] DONE test:visual 12/12 (plain run, zero snapshot updates); /offline baselines regenerated banner-free from pristine copy and committed WITH code — desktop /login blip root-caused as a transient splash-capture flake (color-stats: actual carried splash glows; rerun 2/2 + full 12/12 green), baseline untouched
- [x] DONE git add explicit paths only, secret scan (pre-commit hook), commit
