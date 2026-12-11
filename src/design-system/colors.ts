export const colors = {
  // Prototype "night print" palette (DESIGN.md). Warm obsidian ground, never
  // pure black: the canvas is #0B0B0D and every surface steps up from it.
  bg: "#0B0B0D",
  surface: "#17171B",
  surface2: "#27272D",
  surface3: "#31313A",
  surfaceElevated: "#3A3A44",
  // Warm white ramp. ink4 carries body-sized copy at 6.33:1 on the canvas, so
  // it is no longer decorative-only.
  ink: "#F5F3EF",
  ink2: "#CBC9C3",
  ink3: "#A3A19C",
  ink4: "#94928D",
  // Solid composites, no alpha stacking. Warm greys, not neutral.
  line: "#272728",
  lineSoft: "#19191B",
  lineStrong: "#515151",
  // One accent: coral. 6.35:1 on the canvas, so it is safe for small text and
  // icons as well as fills. Filled CTAs use accentInk (dark), never white:
  // white on #FF5A3D is 3.1:1 and fails AA.
  accent: "#FF5A3D",
  accentOnDark: "#FF7A52",
  accentCta: "#FF5A3D",
  accentPress: "#E2482C",
  accentHover: "#FF5A3D",
  accentInk: "#0B0B0D",
  accentSoft: "#3B1912",
  error: "#E5484D",
  success: "#30A46C",
  save: "#F5C518",
  like: "#FF3D6B",
  verified: "#CBC9C3",
  glassFill: "rgba(245,243,239,0.12)",
  glassBorder: "rgba(245,243,239,0.15)",
  // Keyboard focus indicator. WCAG 2.2 SC 1.4.11 needs >=3:1; 17.7:1 on the
  // canvas. Elements that call `outline:none` must restate it as
  // var(--color-focus-ring) — a border-colour bump is not an indicator.
  focusRing: "rgba(245,243,239,0.9)",
  scrim: "rgba(11,11,13,0.55)",
} as const;

export type ColorToken = keyof typeof colors;
