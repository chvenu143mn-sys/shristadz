"use client";

import { Video } from "lucide-react";

import { cn } from "@/utils/cn";
import { colors } from "@/design-system";

import {
  Skeleton,
  FeedSkeleton,
  VideoGridSkeleton,
  ListRowSkeleton,
} from "@/lib/ui/Skeleton";

type LoadingStateProps = {
  variant?: "feed" | "grid" | "list" | "profile" | "default";
  /** Shorter than a full viewport - for loading.tsx inside an existing shell. */
  compact?: boolean;
  className?: string;
};

function ProfileSkeleton() {
  return (
    <div className="flex flex-col">
      <div className="flex flex-col items-center gap-3 px-4 pb-5 pt-8">
        <Skeleton width="96px" height="96px" rounded="full" />
        <div className="flex flex-col items-center gap-1.5">
          <Skeleton width="140px" height="18px" />
          <Skeleton width="100px" height="13px" />
        </div>
        <div className="mt-1 flex items-center gap-8">
          {Array.from({ length: 3 }).map((_, i) => (
            <div key={i} className="flex flex-col items-center gap-1">
              <Skeleton width="44px" height="16px" />
              <Skeleton width="56px" height="11px" />
            </div>
          ))}
        </div>
        <Skeleton width="180px" height="40px" rounded="full" className="mt-2" />
      </div>
      <div className="flex items-center border-b border-line px-4">
        {Array.from({ length: 3 }).map((_, i) => (
          <div key={i} className="flex flex-1 justify-center py-3">
            <Skeleton width="24px" height="24px" />
          </div>
        ))}
      </div>
      <VideoGridSkeleton count={6} />
    </div>
  );
}

export function LoadingState({ variant = "default", compact = false, className }: LoadingStateProps) {
  const height = compact ? "min-h-[60dvh]" : "min-h-[100dvh]";
  if (variant === "feed") {
    return (
      <div role="status" aria-label="Loading feed" className={className}>
        <FeedSkeleton />
      </div>
    );
  }

  if (variant === "grid") {
    return (
      <div role="status" aria-label="Loading grid" className={cn(height, "bg-bg", className)}>
        <VideoGridSkeleton count={9} />
      </div>
    );
  }

  if (variant === "list") {
    return (
      <div role="status" aria-label="Loading list" className={cn(height, "bg-bg", className)}>
        <ListRowSkeleton count={8} />
      </div>
    );
  }

  if (variant === "profile") {
    return (
      <div role="status" aria-label="Loading profile" className={cn(height, "bg-bg", className)}>
        <ProfileSkeleton />
      </div>
    );
  }

  return (
    <div
      role="status"
      aria-label="Loading"
      className={cn(
        "flex w-full items-center justify-center bg-bg",
        height,
        className
      )}
    >
      <div
        style={{
          width: 60,
          height: 60,
          borderRadius: "var(--radius-rmd)",
          display: "grid",
          placeItems: "center",
          background: colors.surface,
          border: "1px solid var(--color-line)",
        }}
        aria-hidden
      >
        <Video size={27} strokeWidth={1.75} style={{ color: "var(--color-ink3)" }} />
      </div>
    </div>
  );
}
