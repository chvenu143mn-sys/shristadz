"use client";

import { useRouter } from "next/navigation";
import { ErrorState } from "./ErrorState";

type LoadErrorProps = {
  title?: string;
  description?: string;
  /** Shorter than a full viewport - for a failure rendered inside an existing shell. */
  compact?: boolean;
  className?: string;
};

/**
 * Retryable load failure for server components. A render throw in a page body
 * would go straight to the route error boundary and lose the surrounding
 * chrome; this keeps the visitor in place and re-runs the server render.
 */
export function LoadError({
  title = "Something went wrong",
  description = "We couldn't load this content - check your connection and try again.",
  compact = false,
  className,
}: LoadErrorProps) {
  const router = useRouter();
  return (
    <div className={compact ? "contents [&>div]:min-h-[40dvh] [&>div]:py-10" : "contents"}>
      <ErrorState
        title={title}
        description={description}
        onRetry={() => router.refresh()}
        className={className}
      />
    </div>
  );
}
