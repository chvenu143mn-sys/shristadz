# Penpot UI Rebuild — progress

Target: brand-new Penpot file, full UI/UX of Getnayi (main + admin), DESIGN.md-faithful, all UI/UX laws enforced.

## Pages (9)

| # | Page | Status |
|---|------|--------|
| 1 | 🎨 Design Tokens | DONE (1440x2474, verified export) |
| 2 | 🧩 UI Kit — Components | DONE (1440x2005, verified export) |
| 3 | 📱 Main — Mobile | IN PROGRESS — 23 of ~57 screens built (01–23 verified-by-export where noted) |
| 4 | 🖥️ Main — Desktop | pending |
| 5 | 📋 Main — Tablet | pending |
| 6 | ⚙️ Admin — Desktop | pending |
| 7 | 📱 Admin — Mobile & Tablet | pending |
| 8 | 🖼️ Illustrations & States | pending |
| 9 | 🏷️ Brand Assets | pending |

## Mobile screen inventory (board `802f3c01-8fd4-80f9-8008-cb5cd518056d`)

Built (23): 01 Feed · 02 Product sheet · 03 Discover · 04 Search results · 05 Profile-own · 06 Profile-creator · 07 Upload · 08 Settings · 09 Legal & consent · 10 Login · 11 Signup · 12 Onboarding · 13 Offline · 14 Maintenance · 15 Error · 16 Not found · 17 Login MFA · 18 Forgot password · 19 Reset password · 20 Verify email · 21 Email verified · 22 Account pending · 23 Reactivate account

Remaining (template-driven, ~34): legal hub/terms/guidelines/cookies/doc · search · trending · hashtags · categories · category detail · hashtag page · best posts · saved · alerts · activity · followers · following · comments · about · contact · help · video detail · product detail · profile edit · creator setup · creator workspace · become creator · brand page · brand application · deals · settings/account · settings/security · settings/privacy · settings/notifications · settings/billing · settings/media · settings/analytics · settings/blocked · settings/feedback · upload main

Then: Main Desktop (SideNav 232) → Main Tablet (834) → Admin Desktop (sidebar + DataTable) → Admin Mobile/Tablet → Illustrations & States → Brand Assets.

## Penpot API learnings (verified by probe)

- Flex: `shape.addFlexLayout()` returns the ONLY usable accessor; gaps work via `columnGap`/`rowGap` on THAT object (`f.gap` = silent no-op; setting `columnGap` on the shape = silent expando).
- Sizing enum: `"fix"` valid; `"fixed"` throws.
- Text bounds resolve async (~250ms): never trust width/height right after creation; never assign `x`/`y` (absolute) where parent-relative is meant — use `penpotUtils.setParentXY`.
- Shape `type` for rects is `"rectangle"`; fills are lowercased (`#c93e17`).
- Names containing `/` are normalized to `"a / b"` by Penpot.
- `text.align = "center"` works with `growType = "fixed"`.
- **Reloading/navigating the Penpot browser tab kills the MCP WebSocket and `penpotUtils`/`storage` become undefined.** A Penpot plugin (or the MCP client link) cannot relaunch itself from inside `execute_code` — the connection must be re-established by the user/harness, not via DOM clicking. Do NOT reload the Penpot tab mid-build; batch work into `execute_code` calls instead.

## MCP connection — root cause + fix (diagnosed 2026-10-15)

- penpot MCP is a **remote** server (`~/.config/opencode/opencode.jsonc` → `penpot.url = https://design.penpot.app/mcp/stream?userToken=…`). It is **native** Penpot MCP (no plugin — Plugins manager is empty; toolbar shows a green **"MCP connected"** dot).
- **Two different code paths:** `export_shape` = stateless HTTP POST to `design.penpot.app/api/export` (survives a tab reload — this is why export still returns the real board). `execute_code` = **session-bound** to the live browser document context (needs the pre-reload session).
- **Symptom of a stale session:** `execute_code` returns *immediately* (no timeout) with `penpot`/`penpotUtils`/`storage` all `undefined` = OpenCode answered from a **local fallback sandbox**, never reaching Penpot. (A true Penpot-side failure instead times out with `http error … /api/export`.)
- **Fix:** only an OpenCode-side MCP reconnect rebinds the session. There is **no** restart tool and no MCP resources exposed. Requires `/mcp` → reconnect `penpot`, or restart the OpenCode session. Penpot-side toggles (MCP server → Disconnect/Manage, toolbar MCP button, Plugins manager) do **NOT** fix it — verified all dead ends.
- While blocked: `export_shape` on known board IDs still works for visual verification; all work is cloud-saved.

## UI/UX laws checklist (applied on every screen)

Fitts 44px min · Von Restorff one primary CTA/surface · Hick grouped/progressive · Miller 5±2 · Jakob familiar patterns · Gestalt proximity/similarity · serial position nav order · Zeigarnik steppers · Tesler hide complexity in sheets · Nielsen error prevention (confirm sheets) · visibility of system status (load/empty/error) · WCAG AA ramp (body ≥4.5:1, focus white/90, ink4 decorative-only) · consistency (rmd 12 / pill, one accent).
