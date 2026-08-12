// Premium Motion Variants (S1 Foundation)
// framer-motion presets — animate transform + opacity only (hardware accelerated).
// Consumers should wrap these in useReducedMotion() when mounting.

export const motionVariants = {
  fadeIn: {
    hidden: { opacity: 0 },
    visible: {
      opacity: 1,
      transition: { duration: 0.18, ease: "easeOut" },
    },
  },
  slideUp: {
    hidden: { opacity: 0, y: 20 },
    visible: {
      opacity: 1,
      y: 0,
      transition: { duration: 0.28, ease: "easeOut" },
    },
  },
  scaleIn: {
    hidden: { opacity: 0, scale: 0.95 },
    visible: {
      opacity: 1,
      scale: 1,
      transition: { duration: 0.18, ease: "easeOut" },
    },
  },
} as const;