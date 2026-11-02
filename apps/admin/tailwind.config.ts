import type { Config } from "tailwindcss";
import { colors, typography, radius, shadows, animations, zIndex } from "./src/design-system";

const config: Config = {
  content: ["./src/**/*.{js,ts,jsx,tsx,mdx}"],
  theme: {
    extend: {
      colors: {
        bg: colors.bg,
        surface: { DEFAULT: colors.surface, 2: colors.surface2 },
        line: { DEFAULT: colors.line, strong: colors.lineStrong },
        accent: {
          DEFAULT: colors.accent,
          ink: colors.accentInk,
          soft: colors.accentSoft,
          glow: colors.accentGlow,
        },
        ink: { DEFAULT: colors.ink, 2: colors.ink2, 3: colors.ink3 },
        like: colors.like,
        verified: colors.verified,
        error: colors.error,
        success: colors.success,
        warning: colors.warning,
        glass: { fill: colors.glassFill, border: colors.glassBorder },
      },
      borderRadius: radius,
      zIndex,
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
