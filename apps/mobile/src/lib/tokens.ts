/**
 * Design tokens — mirrors DESIGN.md and DESIGN_SYSTEM.md from the web app.
 * Pure black canvas, vermillion accent, TikTok-red like, neutral-grey verified.
 */

export const colors = {
  bg: "#000000",
  surface: "#111318",
  surface2: "#18191F",
  surfaceElevated: "#1F2128",

  ink: "#FFFFFF",
  ink2: "rgba(255,255,255,0.70)",
  ink3: "rgba(255,255,255,0.45)",
  ink4: "rgba(255,255,255,0.25)",

  accent: "#E8491D",
  accentCta: "#C93E17",
  accentPress: "#B23511",
  accentSoft: "rgba(232,73,29,0.15)",

  like: "#FE2C55",
  save: "#FFFFFF",
  verified: "#D7D9DE",

  line: "rgba(255,255,255,0.10)",
  lineStrong: "rgba(255,255,255,0.20)",
  lineSoft: "rgba(255,255,255,0.06)",

  // Frosted glass (on-video only)
  glassFill: "rgba(255,255,255,0.12)",
  glassBorder: "rgba(255,255,255,0.15)",

  // Scrims
  scrimTop: "rgba(0,0,0,0.35)",
  scrimBottom: "rgba(0,0,0,0.80)",

  error: "#FE2C55",
  success: "#30D158",
  warning: "#FF9F0A",
};

export const radius = {
  sm: 8,
  md: 12,
  lg: 16,
  xl: 20,
  pill: 999,
};

export const spacing = {
  xs: 4,
  sm: 8,
  md: 12,
  lg: 16,
  xl: 20,
  xxl: 24,
  xxxl: 32,
};

export const typography = {
  // Nav label
  navLabel: { fontSize: 10, fontWeight: "600" as const },
  // Product chip / action count
  chip: { fontSize: 13, fontWeight: "600" as const },
  actionCount: { fontSize: 12, fontWeight: "600" as const },
  // Product card
  productName: { fontSize: 13, fontWeight: "600" as const },
  productPrice: { fontSize: 12.5, fontWeight: "700" as const },
  // Creator row
  creatorName: { fontSize: 15, fontWeight: "700" as const },
  creatorSub: { fontSize: 12.5, fontWeight: "500" as const },
  // Caption
  caption: { fontSize: 14, lineHeight: 20, fontWeight: "500" as const },
  // Tabs
  tabActive: { fontSize: 17, fontWeight: "700" as const },
  tabInactive: { fontSize: 16, fontWeight: "600" as const },
  // General
  body: { fontSize: 15, fontWeight: "500" as const },
  bodyBold: { fontSize: 15, fontWeight: "700" as const },
  title: { fontSize: 18, fontWeight: "700" as const },
  h1: { fontSize: 24, fontWeight: "700" as const },
  small: { fontSize: 12, fontWeight: "500" as const },
};

export const TAB_BAR_HEIGHT = 60;
export const TOP_BAR_HEIGHT = 48;
