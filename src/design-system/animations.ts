// Premium Motion Variants (S1 Foundation + native-feel springs)
// transform + opacity only (hardware accelerated).
// iOS-like spring curves: match the --ease-spring token, never linear.
// Consumers must respect useReducedMotion() when mounting.

export const NATIVE_SPRING = "cubic-bezier(0.32,0.72,0,1)";
export const NATIVE_CALM = "cubic-bezier(0.2,0.8,0.2,1)";

export const nativeTransition = {
  micro: `90ms ${NATIVE_SPRING}`,
  state: `150ms ${NATIVE_SPRING}`,
  sheet: `300ms ${NATIVE_SPRING}`,
  sheetOut: `200ms ${NATIVE_SPRING}`,
} as const;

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