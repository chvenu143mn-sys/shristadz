"use client";

import { useState } from "react";
import { categories } from "@/features/feed";
import { cn } from "@/utils/cn";

type FeedTabsProps = {
  active: string;
  onChange: (id: string) => void;
};

export function FeedTabs({ active, onChange }: FeedTabsProps) {
  return (
    <div
      className="fixed inset-x-0 top-0 z-30 bg-gradient-to-b from-black/50 to-transparent"
      style={{ paddingTop: "env(safe-area-inset-top)" }}
    >
      <div className="mx-auto max-w-[480px] px-4 pt-3">
        <div className="flex items-center justify-center gap-5 pb-3">
          <button
            type="button"
            className="text-headline text-ink-2 transition-colors duration-state ease-calm"
          >
            Following
          </button>
          <button
            type="button"
            className="relative text-title font-bold text-ink transition-colors duration-state ease-calm"
          >
            For You
            <span className="absolute -bottom-1.5 left-1/2 h-0.5 w-[22px] -translate-x-1/2 rounded-full bg-white" />
          </button>
        </div>
        <nav
          className="no-scrollbar flex items-center gap-2 overflow-x-auto"
          aria-label="Feed categories"
        >
          {categories.map((c) => {
            const isActive = c.id === active;
            return (
              <button
                key={c.id}
                type="button"
                onClick={() => onChange(c.id)}
                aria-current={isActive ? "page" : undefined}
                className={cn(
                  "shrink-0 rounded-full px-3.5 py-1.5 text-caption font-semibold transition-colors duration-state ease-calm",
                  isActive
                    ? "bg-white text-black"
                    : "bg-black/45 border border-line text-ink-2 hover:text-ink"
                )}
              >
                {c.label}
              </button>
            );
          })}
        </nav>
      </div>
    </div>
  );
}
