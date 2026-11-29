"use client";

import { useEffect } from "react";
import { reportAdminError } from "@/lib/admin-telemetry";

/**
 * Panel-wide error boundary. Without this a render throw anywhere under
 * /(panel) fell through to Next's default screen, which offers no way back to
 * the dashboard and no re-auth path on an expired session.
 */
export default function PanelError({
  error,
  reset,
}: {
  error: Error & { digest?: string };
  reset: () => void;
}) {
  useEffect(() => {
    reportAdminError(error, "panel", "render");
  }, [error]);

  return (
    <div className="flex min-h-[60dvh] flex-col items-center justify-center gap-4 text-center">
      <h1 className="text-headline font-bold text-ink">Something went wrong</h1>
      <p className="max-w-[420px] text-label text-ink-2">
        This screen failed to render. Retrying is safe — nothing was changed.
        {error.digest ? <span className="block pt-1 text-micro text-ink-3">Reference: {error.digest}</span> : null}
      </p>
      <div className="flex flex-wrap items-center justify-center gap-2">
        <button
          type="button"
          onClick={reset}
          className="inline-flex h-9 items-center justify-center rounded-full bg-accent px-4 text-label font-semibold text-accent-ink transition-colors hover:brightness-110"
        >
          Try again
        </button>
        <a
          href="/dashboard"
          className="inline-flex h-9 items-center justify-center rounded-full border border-line bg-surface px-4 text-label font-semibold text-ink transition-colors hover:border-line-strong"
        >
          Back to dashboard
        </a>
        <a
          href="/login"
          className="inline-flex h-9 items-center justify-center rounded-full px-4 text-label font-semibold text-ink-2 transition-colors hover:text-ink"
        >
          Sign in again
        </a>
      </div>
    </div>
  );
}
