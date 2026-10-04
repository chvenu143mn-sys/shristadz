"use client";

import { TriangleAlert } from "lucide-react";
import { cn } from "@/utils/cn";
import { Button } from "@/components/ui/Button";

type ErrorStateProps = {
  title?: string;
  description?: string;
  onRetry?: () => void;
  className?: string;
};

export function ErrorState({
  title = "Something went wrong",
  description = "We couldn't load this content",
  onRetry,
  className,
  code,
  retryAfterSeconds,
}: ErrorStateProps & { code?: string; retryAfterSeconds?: number }) {
  const isRateLimited = code === "RATE_LIMITED";
  return (
    <div
      role="alert"
      className={cn(
        "flex min-h-[60dvh] w-full flex-col items-center justify-center gap-3 px-6 py-16 text-center",
        className
      )}
    >
      <TriangleAlert size={28} strokeWidth={1.75} className="text-ink-3" aria-hidden="true" />
      <h2 className="text-headline text-ink">{isRateLimited ? "Slow down a moment" : title}</h2>
      <p className="max-w-[280px] text-body text-ink-3">
        {isRateLimited
          ? retryAfterSeconds && retryAfterSeconds > 0
            ? `Too many requests. Please try again in ${retryAfterSeconds} seconds.`
            : "Too many requests. Please wait a moment, then try again."
          : description}
      </p>
      {onRetry && (
        <Button
          variant="primary"
          size="md"
          onClick={onRetry}
          aria-label="Retry loading content"
          className="mt-3"
        >
          Try again
        </Button>
      )}
    </div>
  );
}