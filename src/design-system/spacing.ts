export const spacing = [0, 4, 8, 12, 16, 20, 24, 32, 40, 48, 64];

export const radius = {
  rsm: "6px",
  rmd: "10px",
  rlg: "16px",
  full: "9999px",
};

export const shadows = {
  sheet: "0 8px 24px rgba(0,0,0,0.45)",
  sheetUp: "0 -12px 40px rgba(0,0,0,0.45)",
  card: "0 4px 20px rgba(0,0,0,0.40)",
  toast: "0 12px 24px rgba(0,0,0,0.40)",
  hard: "3px 3px 0 rgba(0,0,0,1)",
};

export const animations = {
  transitionTimingFunction: {
    calm: "cubic-bezier(0.2,0.8,0.2,1)",
    spring: "cubic-bezier(0.32,0.72,0,1)",
  },
  transitionDuration: {
    micro: "90ms",
    state: "150ms",
    sheet: "300ms",
    sheetOut: "200ms",
  },
  animation: {
    "fade-in": "fadeIn 200ms cubic-bezier(0.2,0.8,0.2,1)",
    "slide-up": "slideUp 300ms cubic-bezier(0.32,0.72,0,1)",
    "slide-down": "slideDown 200ms cubic-bezier(0.32,0.72,0,1)",
    shimmer: "shimmer 1.8s linear infinite",
    "feed-flash": "feedFlash 550ms cubic-bezier(0.2,0.8,0.2,1)",
  },
  keyframes: {
    fadeIn: { "0%": { opacity: "0" }, "100%": { opacity: "1" } },
    slideUp: { "0%": { transform: "translateY(100%)" }, "100%": { transform: "translateY(0)" } },
    slideDown: { "0%": { transform: "translateY(0)" }, "100%": { transform: "translateY(100%)" } },
    shimmer: { "0%": { backgroundPosition: "-200px 0" }, "100%": { backgroundPosition: "calc(200px + 100%) 0" } },
    feedFlash: {
      "0%": { opacity: "0", transform: "scale(0.85)" },
      "20%": { opacity: "1", transform: "scale(1)" },
      "65%": { opacity: "1", transform: "scale(1)" },
      "100%": { opacity: "0", transform: "scale(1.1)" },
    },
  },
};
