export const colors = {
  bg: "#000000",
  surface: "#111318",           // Premium charcoal (was rgba(255,255,255,0.06))
  surface2: "#18191F",          // Lighter charcoal (was rgba(255,255,255,0.10))
  surface3: "#1E1F26",          // Even lighter (was rgba(255,255,255,0.12))
  ink: "#FFFFFF",
  ink2: "rgba(255,255,255,0.70)",
  ink3: "rgba(255,255,255,0.48)",
  line: "rgba(255,255,255,0.10)",
  lineStrong: "rgba(255,255,255,0.18)",
accent: "#FF6A00",            // ORANGE premium commerce accent (was #5B5FE6)
  accentInk: "#FFFFFF",
  accentSoft: "rgba(255,106,0,0.14)",
  error: "#E5484D",             // Destructive actions
  success: "#30A46C",           // Success feedback
  like: "#FE2C55",              // Pink for likes/heart actions
  verified: "#D7D9DE",          // NEUTRAL grey-blue (was blue #1DA1F2)
  glassFill: "rgba(255,255,255,0.12)",
  glassBorder: "rgba(255,255,255,0.15)",
} as const;

export type ColorToken = keyof typeof colors;
