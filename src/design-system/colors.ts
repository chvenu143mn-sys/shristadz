export const colors = {
  bg: "#000000",
  surface: "#060607",
  surface2: "#0D0D0F",
  line: "rgba(255,255,255,0.12)",
  lineStrong: "rgba(255,255,255,0.18)",
  ink: "#FFFFFF",
  ink2: "rgba(255,255,255,0.70)",
  ink3: "rgba(255,255,255,0.45)",
  accent: "#9FFF00",
  accentInk: "#0A0A0B",
  accentSoft: "rgba(159,255,0,0.14)",
  accentGlow: "rgba(159,255,0,0.35)",
  like: "#FE2C55",
  verified: "#1DA1F2",
  glassFill: "rgba(255,255,255,0.12)",
  glassBorder: "rgba(255,255,255,0.15)",
} as const;

export type ColorToken = keyof typeof colors;
