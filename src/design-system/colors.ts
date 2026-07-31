export const colors = {
  bg: "#000000",
  surface: "#0A0A0B",
  surface2: "#141416",
  line: "rgba(255,255,255,0.10)",
  lineStrong: "rgba(255,255,255,0.15)",
  ink: "#FFFFFF",
  ink2: "rgba(255,255,255,0.70)",
  ink3: "rgba(255,255,255,0.45)",
  accent: "#6366F1",
  accentInk: "#FFFFFF",
  accentSoft: "rgba(99,102,241,0.14)",
  like: "#FE2C55",
  verified: "#1DA1F2",
  glassFill: "rgba(255,255,255,0.12)",
  glassBorder: "rgba(255,255,255,0.15)",
} as const;

export type ColorToken = keyof typeof colors;
