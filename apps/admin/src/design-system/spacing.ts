export const spacing = [0, 4, 8, 12, 16, 20, 24, 32, 40, 48, 64];

export const radius = {
  rsm: "8px",
  rmd: "10px",
  rlg: "12px",
  full: "9999px",
};

export const shadows = {
  float: "0 8px 24px rgba(0,0,0,0.45)",
};

export const animations = {
  transitionTimingFunction: {
    calm: "cubic-bezier(0.2,0.8,0.2,1)",
  },
  transitionDuration: {
    micro: "90ms",
    state: "120ms",
    sheet: "160ms",
  },
  animation: {
    "fade-in": "fadeIn 120ms cubic-bezier(0.2,0.8,0.2,1)",
    "slide-up": "slideUp 160ms cubic-bezier(0.2,0.8,0.2,1)",
    "pulse-soft": "pulseSoft 1.6s ease-in-out infinite",
    "shimmer": "shimmer 1.8s linear infinite",
  },
  keyframes: {
    fadeIn: { "0%": { opacity: "0" }, "100%": { opacity: "1" } },
    slideUp: { "0%": { transform: "translateY(100%)" }, "100%": { transform: "translateY(0)" } },
    pulseSoft: { "0%,100%": { opacity: "1" }, "50%": { opacity: "0.5" } },
    shimmer: { "0%": { backgroundPosition: "-200px 0" }, "100%": { backgroundPosition: "calc(200px + 100%) 0" } },
  },
};
