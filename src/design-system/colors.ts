export const colors = {
  bg: "#000000",
  surface: "#111318",           // Premium charcoal (was rgba(255,255,255,0.06))
  surface2: "#18191F",          // Lighter charcoal (was rgba(255,255,255,0.10))
  surface3: "#1E1F26",          // Even lighter (was rgba(255,255,255,0.12))
  surfaceElevated: "#1F2128",   // Highest plane (sheets, menus above surface3)
  ink: "#FFFFFF",
  // Solid composites of the legacy white-alpha ramps over the standard charcoal
  // surface (#111318). Same visual weight, no alpha stacking (anti-slop #7).
  ink2: "#B8B8B8",
  ink3: "#A0A0A0",
  ink4: "#5D5D5D", // DECORATIVE-ONLY (~2.7:1 on black) — pending-state icons, chevrons, off-state marks. Never body copy (needs 4.5:1, use ink3).
  line: "#292929",
  lineSoft: "#1F1F1F",
  lineStrong: "#3C3C3C",
  // Locked accent ramp (DESIGN_SYSTEM.md §2.3) — vermillion. The bright
  // accent is icons/large-text only (3.89:1); filled CTAs must use
  // accent.cta #C93E17 (5.02:1 AA) and pressed states accent.press
  // #B23511 (6.16:1). Legacy #FF6A00 failed AA (2.87:1) — do not revert.
  accent: "#E8491D",            // Icons, selected states, large display text (3.89:1)
  // AA-safe accent FOREGROUND for small text and icons on dark surfaces
  // (8.16:1 on #000000). Fills stay on the locked accent ramp; this token is
  // only for text/foreground where 4.5:1 is required.
  accentOnDark: "#FF7A52",
  accentCta: "#C93E17",         // Filled primary-button background (5.02:1 AA)
  accentPress: "#B23511",      // Pressed state (6.16:1)
  accentHover: "#E8491D",      // Hover state aligned to vermillion ramp
  accentInk: "#FFFFFF",
  accentSoft: "#331A13",        // Solid composite of accent @16% over #111318
  error: "#E5484D",             // Destructive actions
  success: "#30A46C",           // Success feedback
  save: "#F5C518",              // Bookmark/save actions (amber, distinct from like pink)
  like: "#FE2C55",              // Pink for likes/heart actions
  verified: "#D7D9DE",          // NEUTRAL grey-blue (was blue #1DA1F2)
  glassFill: "rgba(255,255,255,0.12)",
  glassBorder: "rgba(255,255,255,0.15)",
  // Keyboard focus indicator. WCAG 2.2 SC 1.4.11 needs >=3:1; this is 16.75:1
  // on #000000 and on #111318. Elements that call `outline:none` must restate
  // it as var(--color-focus-ring)  -  a border-colour bump is not an indicator.
  focusRing: "rgba(255,255,255,0.9)",
  scrim: "rgba(0,0,0,0.55)",        // Dark gradient blocker behind sheets/overlays
} as const;

export type ColorToken = keyof typeof colors;
