// Premium Motion Variants (S1 Foundation + native-feel springs)
// transform + opacity only (hardware accelerated).
// iOS-like spring curves: match the --ease-spring token, never linear.
// Consumers must respect useReducedMotion() when mounting.

export const motionVariants = {
  fadeIn: {
    hidden: { opacity: 0 },
    visible: {
      opacity: 1,
      transition: { duration: 0.18, ease: [0.32, 0.72, 0, 1] },
    },
  },
  slideUp: {
    hidden: { opacity: 0, y: 20 },
    visible: {
      opacity: 1,
      y: 0,
      transition: { duration: 0.3, ease: [0.32, 0.72, 0, 1] },
    },
  },
  scaleIn: {
    hidden: { opacity: 0, scale: 0.95 },
    visible: {
      opacity: 1,
      scale: 1,
      transition: { duration: 0.18, ease: [0.32, 0.72, 0, 1] },
    },
  },
  sheetIn: {
    hidden: { opacity: 0.4, y: "100%" },
    visible: {
      opacity: 1,
      y: "0%",
      transition: { duration: 0.3, ease: [0.32, 0.72, 0, 1] },
    },
  },
  pop: {
    hidden: { opacity: 0, scale: 0.9 },
    visible: {
      opacity: 1,
      scale: 1,
      transition: { duration: 0.15, ease: [0.32, 0.72, 0, 1] },
    },
  },
} as const;