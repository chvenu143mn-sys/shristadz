# Getnayi — GN-2 Penpot Kit

71 boards · mobile-first (390×844) · new design system, independent of legacy specs.

## What's inside `screens/`

| Group | Boards |
|---|---|
| 00 | Design tokens (color · type · spacing · radius · icons · components · rules) |
| A01–A12 | Login (+error), Signup, Forgot (+sent), Reset, MFA, Verify email, Verified, Delete account, Pending, Reactivate |
| B01–B04 | Onboarding 1–4 (Welcome · Interests · Handle · Mode) |
| C01–C16 | Feed, Video, Comments, Share sheet, Upload (+success), Own profile, Edit, Followers, Following, Public profile, Creator workspace, Become creator, Creator setup, Brand application, Brand profile |
| D01–D11 | Discover, Search (+results), Trending, Deals, Categories (+detail), Hashtags (+detail), Product, Best-of |
| E01–E12 | Settings hub + Account, Billing, Notifications, Privacy, Security, Media, Media analytics, Blocked, Feedback, Legal, Consent |
| F01–F15 | Activity, Alerts, Saved, Pricing, About, Contact, Help, Privacy page, Legal hub, Legal doc, Maintenance, Offline, 404, Consent dialog, System states (toasts/skeleton/error/success) |

## Import into Penpot (2 minutes)

1. Log in at https://design.penpot.app.
2. Open (or create) a file: dashboard → **+ New file** → name it `Getnayi — GN-2`.
3. For each SVG in `screens/`: drag it from Explorer **onto the Penpot canvas**
   (or `Main menu → File → Import`).
4. Each SVG lands as grouped vectors sized to the frame. Select all → right-click →
   **Selection to frame** (or `Ctrl+Alt+G`) to make it a Board if you prefer boards.
5. (Optional, exact typography) Upload the Geist font once:
   workspace **Settings → Fonts → Upload font** (Geist, from geist-font.org / Google Fonts).
   Text layers use `font-family: Geist` and fall back to Inter/system until uploaded.

## Regenerating / editing the system

```
cd design/penpot-kit
node generate.mjs     # rewrites all 71 SVGs from the code in lib.mjs + screens-*.mjs
node serve.mjs        # optional: preview at http://localhost:4173/<board>.svg
```

All measurements live in `lib.mjs` (GN-2 tokens) — edit tokens there and regenerate;
never nudge individual SVGs.

## GN-2 system summary

- Frame 390×844 · safe areas 47/34 · margins 20 · gutters 12 · 4pt grid
- Color: bg #000 · surfaces #101114/#17181D/#1F2127/#26282F · ink 100/72/56/36% white ·
  accent #E8491D / CTA #C93E17 / press #B23511 · like #FE2C55 · save #F5C518 · verified #D7D9DE · ok #2F9E63 · err #E5484D
- Type (Geist): 30/24/20/17/16/15/13/11 with locked weights
- Radius: 8/12/14/20/26 · pill for chips/toggles/avatars only
- Buttons h52/h48/h44 · inputs h52 (16px text, no iOS zoom) · rows h64 · bottom nav 60+34
- One vermillion CTA per surface · 44×44 min touch targets · tabular-nums everywhere
