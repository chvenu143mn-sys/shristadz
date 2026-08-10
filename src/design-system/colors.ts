export const colors = {
  bg: "#000000",
  surface: "rgba(255,255,255,0.06)",
  surface2: "rgba(255,255,255,0.10)",
  surface3: "rgba(255,255,255,0.12)",
  ink: "#FFFFFF",
  ink2: "rgba(255,255,255,0.70)",
  ink3: "rgba(255,255,255,0.48)",
  line: "rgba(255,255,255,0.10)",
  lineStrong: "rgba(255,255,255,0.18)",
  accent: "#5B5FE6",
  accentInk: "#FFFFFF",
  accentSoft: "rgba(91,95,230,0.14)",
  like: "#FE2C55",
  verified: "#1DA1F2",
  glassFill: "rgba(255,255,255,0.12)",
  glassBorder: "rgba(255,255,255,0.15)",
} as const;

export type ColorToken = keyof typeof colors;
