"use client";

import * as React from "react";
import { cn } from "@/utils/cn";
import "@/features/native/native.css";

export function StateCrossfade({
  stateKey,
  children,
  className,
}: {
  stateKey: string;
  children: React.ReactNode;
  className?: string;
}) {
  return (
    <div key={stateKey} className={cn("ntv-crossfade", className)}>
      {children}
    </div>
  );
}
