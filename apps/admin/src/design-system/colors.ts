export const colors = {
  bg: "#000000",
  surface: "#060607",
  surface2: "#0D0D0F",
  line: "rgba(255,255,255,0.12)",
  lineStrong: "rgba(255,255,255,0.18)",
  ink: "#FFFFFF",
  ink2: "rgba(255,255,255,0.70)",
  ink3: "rgba(255,255,255,0.45)",
  // Brand accent. Matches the main app ramp (src/design-system/colors.ts) so the
  // two Vercel projects read as one product. accentInk stays near-black:
  // #0A0A0B on #E8491D is 5.09:1, whereas white-on-vermillion is only 3.89:1.
  accent: "#E8491D",
  accentInk: "#0A0A0B",
  accentSoft: "rgba(232,73,29,0.14)",
  // Retained only because apps/admin/tailwind.config.ts still maps accent.glow
  // to it. Neon chartreuse is gone; nothing renders accent-glow today.
  accentGlow: "rgba(232,73,29,0.35)",
  like: "#FE2C55",
  verified: "#D7D9DE",
  // Semantic layer  -  mirrors the main ramp (src/design-system/colors.ts) so the
  // panel stops reaching for Tailwind palette classes that exist in neither
  // token file.
  error: "#E5484D",
  success: "#30A46C",
  warning: "#F5C518",
  glassFill: "rgba(255,255,255,0.12)",
  glassBorder: "rgba(255,255,255,0.15)",
} as const;

export type ColorToken = keyof typeof colors;
