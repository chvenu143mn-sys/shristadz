"use client";

import { useEffect } from "react";
import { useRouter } from "next/navigation";
import { Button } from "@/components/ui/Button";

export default function GlobalError({
  error,
  reset,
}: {
  error: Error & { digest?: string };
  reset: () => void;
}) {
  const router = useRouter();

  useEffect(() => {
    // Log for debugging; never rendered to the user
    console.error("[global-error]", error);
  }, [error]);

  return (
    <html>
      <body>
        <main className="flex min-h-[100dvh] flex-col items-center justify-center gap-3 bg-black px-6 text-center">
          <p className="text-display text-ink" aria-hidden="true">
            500
          </p>
          <h1 className="text-title text-ink">Something went wrong</h1>
          <p className="max-w-[300px] text-body text-ink-2">
            An unexpected error occurred. Please try again.
          </p>
          <Button
            variant="primary"
            size="md"
            onClick={() => reset()}
            aria-label="Try again"
            className="mt-3"
          >
            Try again
          </Button>
          <button
            type="button"
            onClick={() => router.push("/")}
            className="mt-1 text-body text-ink-2 transition-colors duration-state ease-calm hover:text-ink"
          >
            Go home
          </button>
        </main>
      </body>
    </html>
  );
}