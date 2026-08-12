import type { Config } from "tailwindcss";
import { colors, typography, radius, shadows, animations, spacing, zIndex } from "./src/design-system";

const config: Config = {
  content: ["./src/**/*.{js,ts,jsx,tsx,mdx}"],
  theme: {
    extend: {
      colors: {
        bg: colors.bg,
        surface: {
          DEFAULT: colors.surface,
          2: colors.surface2,
          3: colors.surface3,
        },
        line: { DEFAULT: colors.line, strong: colors.lineStrong },
        ink: { DEFAULT: colors.ink, 2: colors.ink2, 3: colors.ink3 },
        accent: {
          DEFAULT: colors.accent,
          ink: colors.accentInk,
          soft: colors.accentSoft,
          hover: "rgba(255,106,0,0.90)",
          light: "rgba(255,106,0,0.20)",
          dark: "rgba(255,106,0,0.70)",
        },
        error: colors.error,
        success: colors.success,
        like: colors.like,
        verified: colors.verified,
        glass: { fill: colors.glassFill, border: colors.glassBorder },
      },
      spacing: Object.fromEntries(spacing.map(v => [v, `${v}px`])),
      zIndex,
      borderRadius: radius,
      fontFamily: typography.fontFamily,
      fontSize: typography.fontSize,
      boxShadow: shadows,
      transitionTimingFunction: animations.transitionTimingFunction,
      transitionDuration: animations.transitionDuration,
      animation: animations.animation,
      keyframes: animations.keyframes,
    },
  },
  plugins: [],
};

export default config;