import type { Config } from "tailwindcss";
import { colors, typography, radius, shadows, animations, zIndex } from "./src/design-system";

const config: Config = {
  content: ["./src/**/*.{js,ts,jsx,tsx,mdx}"],
  theme: {
    extend: {
      colors: {
        bg: colors.bg,
        surface: { DEFAULT: colors.surface, 2: colors.surface2, 3: colors.surface3, elevated: colors.surfaceElevated },
        line: { DEFAULT: colors.line, soft: colors.lineSoft, strong: colors.lineStrong },
        accent: {
          DEFAULT: colors.accent,
          cta: colors.accentCta,
          press: colors.accentPress,
          hover: colors.accentHover,
          ink: colors.accentInk,
          soft: colors.accentSoft,
        },
        ink: { DEFAULT: colors.ink, 2: colors.ink2, 3: colors.ink3, 4: colors.ink4 },
        focus: colors.focusRing,
        like: colors.like,
        verified: colors.verified,
        error: colors.error,
        success: colors.success,
        save: colors.save,
        glass: { fill: colors.glassFill, border: colors.glassBorder },
        scrim: colors.scrim,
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
