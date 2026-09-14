"use client";

import * as React from "react";
import { cn } from "@/utils/cn";
import "@/features/native/native.css";

type CarouselProps<T> = {
  items: T[];
  renderItem: (item: T, index: number) => React.ReactNode;
  ariaLabel: string;
  className?: string;
};

export function Carousel<T>({ items, renderItem, ariaLabel, className }: CarouselProps<T>) {
  const scrollerRef = React.useRef<HTMLDivElement>(null);

  const onKeyDown = (e: React.KeyboardEvent) => {
    const el = scrollerRef.current;
    if (!el) return;
    const reduced =
      typeof window !== "undefined" &&
      typeof window.matchMedia === "function" &&
      window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    if (e.key === "ArrowRight") {
      el.scrollBy({ left: el.clientWidth * 0.8, behavior: reduced ? "auto" : "smooth" });
    } else if (e.key === "ArrowLeft") {
      el.scrollBy({ left: -el.clientWidth * 0.8, behavior: reduced ? "auto" : "smooth" });
    }
  };

  return (
    <div
      ref={scrollerRef}
      data-testid="carousel-scroller"
      role="list"
      aria-label={ariaLabel}
      tabIndex={0}
      onKeyDown={onKeyDown}
      className={cn(
        "no-scrollbar ntv-carousel flex snap-x snap-mandatory gap-2 overflow-x-auto scroll-px-4 px-4",
        className
      )}
    >
      {items.map((item, i) => (
        <div key={i} role="listitem" className="shrink-0 snap-start">
          {renderItem(item, i)}
        </div>
      ))}
    </div>
  );
}
