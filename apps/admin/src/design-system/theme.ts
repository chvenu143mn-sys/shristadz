import { colors, typography, radius, shadows, animations } from "@/design-system";

export const theme = {
  colors,
  ...typography,
  borderRadius: radius,
  boxShadow: shadows,
  ...animations,
} as const;
