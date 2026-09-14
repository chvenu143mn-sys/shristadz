"use client";

import * as React from "react";
import { cn } from "@/utils/cn";
import { haptic } from "@/lib/haptics";
import "@/features/native/native.css";

type PressableProps = React.ButtonHTMLAttributes<HTMLButtonElement> & {
  hapticKind?: "light" | "medium" | "heavy" | "selection";
  pressScale?: "default" | "subtle";
};

export function Pressable({
  hapticKind = "light",
  pressScale = "default",
  className,
  onClick,
  children,
  ...rest
}: PressableProps) {
  const onPress = (e: React.MouseEvent<HTMLButtonElement>) => {
    haptic(hapticKind);
    onClick?.(e);
  };
  return (
    <button
      type="button"
      onClick={onPress}
      className={cn("ntv-pressable", pressScale === "subtle" && "ntv-pressable-sm", className)}
      {...rest}
    >
      {children}
    </button>
  );
}
