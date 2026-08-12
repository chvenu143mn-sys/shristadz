"use client";

import { TriangleAlert } from "lucide-react";
import { cn } from "@/utils/cn";
import { Button } from "@/components/ui/Button";

type ErrorStateProps = {
  title?: string;
  description?: string;
  onRetry?: () => void;
  illustration?: React.ReactNode;
  className?: string;
};

export function ErrorState({
  title = "Something went wrong",
  description = "We couldn't load this content",
  onRetry,
  illustration,
  className,
}: ErrorStateProps) {
  return (
    <div
      role="alert"
      className={cn(
        "flex min-h-[60dvh] w-full flex-col items-center justify-center gap-3 px-6 py-16 text-center",
        className
      )}
    >
      {illustration ?? <TriangleAlert size={28} strokeWidth={1.75} className="text-ink-3" aria-hidden="true" />}
      <h2 className="text-headline text-ink">{title}</h2>
      <p className="max-w-[280px] text-body text-ink-3">{description}</p>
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