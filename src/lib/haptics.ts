"use client";

type HapticKind = "light" | "medium" | "heavy" | "selection" | "success" | "warning" | "error";

const PATTERNS: Record<HapticKind, number | number[]> = {
  light: 8,
  medium: 15,
  heavy: 25,
  selection: 5,
  success: [10, 40, 10],
  warning: [15, 40, 15],
  error: [25, 40, 25],
};

function canVibrate(): boolean {
  return typeof navigator !== "undefined" && typeof navigator.vibrate === "function";
}

export function haptic(kind: HapticKind = "light"): void {
  if (!canVibrate()) return;
  try {
    navigator.vibrate(PATTERNS[kind]);
  } catch {
    return;
  }
}

export const haptics = {
  tap: () => haptic("light"),
  select: () => haptic("selection"),
  toggle: () => haptic("medium"),
  sheetOpen: () => haptic("light"),
  sheetClose: () => haptic("light"),
  dismiss: () => haptic("medium"),
  success: () => haptic("success"),
  warning: () => haptic("warning"),
  error: () => haptic("error"),
};
