"use client";

import { useEffect, useState } from "react";
import { ArrowLeft, MoreHorizontal, Radio } from "lucide-react";
import { useRouter } from "next/navigation";
import type { Category } from "@/types";
import { apiCategory } from "@/features/feed/mappers";
import { cn } from "@/utils/cn";

type FeedMode = "following" | "foryou";

type FeedTabsProps = {
  mode: FeedMode;
  onModeChange: (mode: FeedMode) => void;
  active: string;
  onChange: (id: string) => void;
  onMore?: () => void;
};

const FOR_YOU: Category = { id: "all", label: "For You" };

export function FeedTabs({ mode, onModeChange, active, onChange, onMore }: FeedTabsProps) {
  const router = useRouter();
  const [categories, setCategories] = useState<Category[]>([FOR_YOU]);

  useEffect(() => {
    let cancelled = false;
    fetch("/api/categories")
      .then((r) => (r.ok ? r.json() : null))
      .then((json) => {
        if (cancelled || !json?.categories) return;
        setCategories([FOR_YOU, ...json.categories.map(apiCategory)]);
      })
      .catch(() => {});
    return () => {
      cancelled = true;
    };
  }, []);

  return (
    <div
      className="fixed inset-x-0 top-0 z-30 bg-gradient-to-b from-black/60 via-black/25 to-transparent"
      style={{ paddingTop: "env(safe-area-inset-top)" }}
    >
      <div className="mx-auto max-w-[480px] px-4 pt-2.5">
        <div className="flex items-center justify-between">
          <button
            type="button"
            aria-label="Back"
            onClick={() => router.back()}
            className="flex h-9 w-9 items-center justify-center rounded-full text-white/80 transition-colors duration-state ease-calm hover:bg-white/10 hover:text-white"
          >
            <ArrowLeft size={21} strokeWidth={1.75} />
          </button>

          <h1 className="text-headline font-bold tracking-tight text-white">Getnayi</h1>

          <div className="flex items-center gap-1.5">
            <span className="flex items-center gap-1.5 rounded-full border border-white/25 bg-white/10 px-2.5 py-1 text-[10px] font-bold tracking-widest text-white backdrop-blur-md">
              <Radio size={11} className="animate-pulse text-accent" fill="currentColor" />
              LIVE
            </span>
            <button
              type="button"
              aria-label="More options"
              onClick={onMore}
              className="flex h-9 w-9 items-center justify-center rounded-full text-white/80 transition-colors duration-state ease-calm hover:bg-white/10 hover:text-white"
            >
              <MoreHorizontal size={20} strokeWidth={1.75} />
            </button>
          </div>
        </div>

        <div className="mt-2 flex items-center justify-center gap-5 pb-3">
          <button
            type="button"
            onClick={() => onModeChange("following")}
            className={cn(
              "text-body transition-colors duration-state ease-calm",
              mode === "following" ? "font-bold text-white" : "text-white/55 hover:text-white/80"
            )}
          >
            Following
          </button>
          <button
            type="button"
            onClick={() => onModeChange("foryou")}
            className={cn(
              "relative text-body transition-colors duration-state ease-calm",
              mode === "foryou" ? "font-bold text-white" : "text-white/55 hover:text-white/80"
            )}
          >
            For You
            {mode === "foryou" && (
              <span className="absolute -bottom-1.5 left-1/2 h-0.5 w-[22px] -translate-x-1/2 rounded-full bg-white" />
            )}
            {mode === "following" && (
              <span className="absolute -bottom-1.5 left-1/2 h-0.5 w-[22px] -translate-x-1/2 rounded-full bg-white" />
            )}
          </button>
        </div>

        <nav
          className="no-scrollbar flex items-center gap-2 overflow-x-auto pb-2"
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
                    : "border border-white/20 bg-black/45 text-white/70 hover:text-white"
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
