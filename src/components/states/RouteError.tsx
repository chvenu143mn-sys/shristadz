"use client";

import { useEffect } from "react";
import { ErrorState } from "./ErrorState";

type RouteErrorProps = {
  /** Segment name used in the console line, e.g. "video". */
  scope: string;
  title: string;
  description: string;
  error: Error & { digest?: string };
  reset: () => void;
};

/**
 * Shared body for segment-level `error.tsx` boundaries. Keeping the chrome is
 * the point: the user stays in the surface that failed and can retry in place
 * instead of being dropped on the root 500 screen.
 */
export function RouteError({ scope, title, description, error, reset }: RouteErrorProps) {
  useEffect(() => {
    console.error(`[error] ${scope}`, error);
  }, [error, scope]);

  return <ErrorState title={title} description={description} onRetry={reset} />;
}
